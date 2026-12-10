// Synthetic recovery candidate; no account reset, server integration or real member keys.
const fail=()=>{throw Error("recovery rejected")};
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");
function bytes(s,n){if(typeof s!=="string"||s.length!==2*n||!/^[0-9a-f]+$/.test(s))fail();return Uint8Array.from(s.match(/../g),x=>parseInt(x,16))}
function scope(v){if(!v||typeof v.vaultId!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(v.vaultId)||!Number.isSafeInteger(v.keyVersion)||v.keyVersion<1)fail();return {vaultId:v.vaultId,keyVersion:v.keyVersion}}
const aad=s=>new TextEncoder().encode(JSON.stringify(["KINDELORA-REFLECT-RECOVERY",1,s.vaultId,s.keyVersion]));
const key=(c,b,usages)=>c.subtle.importKey("raw",b,{name:"AES-GCM"},false,usages);
export async function provisionRecovery(c,expected){
 let secret,raw;
 try{
  const s=scope(expected);secret=c.getRandomValues(new Uint8Array(32));raw=c.getRandomValues(new Uint8Array(32));
  const wrapping=await key(c,secret,["encrypt"]),vaultKey=await key(c,raw,["encrypt","decrypt"]),iv=c.getRandomValues(new Uint8Array(12));
  const wrapped=await c.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(s),tagLength:128},wrapping,raw);
  return Object.freeze({vaultKey,recoveryCode:hex(secret),record:Object.freeze({version:1,...s,iv:hex(iv),wrapped:hex(new Uint8Array(wrapped))})});
 }catch{fail()}finally{secret?.fill(0);raw?.fill(0)}
}
export async function recoverVaultKey(c,expected,record,recoveryCode){
 let secret,raw;
 try{
  const s=scope(expected),fields=["version","vaultId","keyVersion","iv","wrapped"];
  if(!record||Object.keys(record).length!==fields.length||!fields.every(f=>Object.hasOwn(record,f))||record.version!==1||record.vaultId!==s.vaultId||record.keyVersion!==s.keyVersion)fail();
  secret=bytes(recoveryCode,32);const iv=bytes(record.iv,12),wrapped=bytes(record.wrapped,48);
  const wrapping=await key(c,secret,["decrypt"]);
  raw=new Uint8Array(await c.subtle.decrypt({name:"AES-GCM",iv,additionalData:aad(s),tagLength:128},wrapping,wrapped));
  if(raw.length!==32)fail();
  return await key(c,raw,["encrypt","decrypt"]);
 }catch{fail()}finally{secret?.fill(0);raw?.fill(0)}
}
