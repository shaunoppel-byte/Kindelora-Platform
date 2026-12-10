// Synthetic-only cryptographic envelope candidate; not an account boundary or deployed vault.
const fail=()=>{throw new Error("vault operation rejected")};
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
function unhex(value,min,max){
 if(typeof value!=="string"||value.length<min*2||value.length>max*2||value.length%2||!/^[0-9a-f]+$/.test(value))fail();
 return Uint8Array.from(value.match(/../g),b=>parseInt(b,16));
}
function scope(s){
 if(!s||!id(s.vaultId)||!id(s.entryId)||!Number.isSafeInteger(s.revision)||s.revision<1||!Number.isSafeInteger(s.keyVersion)||s.keyVersion<1)fail();
 return Object.freeze({vaultId:s.vaultId,entryId:s.entryId,revision:s.revision,keyVersion:s.keyVersion});
}
const aad=s=>new TextEncoder().encode(JSON.stringify(["KINDELORA-REFLECT",1,s.vaultId,s.entryId,s.revision,s.keyVersion]));
function checkKey(key){
 if(!key||key.type!=="secret"||key.extractable!==false||key.algorithm?.name!=="AES-GCM"||key.algorithm.length!==256||!key.usages.includes("encrypt")||!key.usages.includes("decrypt"))fail();
}
export async function makeSyntheticKey(crypto){
 return crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
export async function seal(crypto,key,expected,text){
 try{
  checkKey(key);const s=scope(expected);
  if(typeof text!=="string"||!text.trim()||text.length>20000)fail();
  const bytes=new TextEncoder().encode(text);
  // Reject lossy UTF-16 encoding rather than silently altering approved text.
  if(new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes)!==text)fail();
  const iv=crypto.getRandomValues(new Uint8Array(12));
  try{
   const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(s),tagLength:128},key,bytes);
   return Object.freeze({version:1,algorithm:"AES-256-GCM",...s,iv:hex(iv),ciphertext:hex(new Uint8Array(encrypted))});
  }finally{bytes.fill(0)}
 }catch{fail()}
}
export async function open(crypto,key,expected,envelope){
 try{
  checkKey(key);const s=scope(expected);
  const fields=["version","algorithm","vaultId","entryId","revision","keyVersion","iv","ciphertext"];
  if(!envelope||Object.keys(envelope).length!==fields.length||!fields.every(f=>Object.hasOwn(envelope,f))||envelope.version!==1||envelope.algorithm!=="AES-256-GCM"||Object.keys(s).some(k=>envelope[k]!==s[k]))fail();
  const iv=unhex(envelope.iv,12,12),ciphertext=unhex(envelope.ciphertext,17,60016);
  const raw=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:aad(s),tagLength:128},key,ciphertext));
  try{
   const text=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(raw);
   if(!text.trim()||text.length>20000)fail();
   return text;
  }finally{raw.fill(0)}
 }catch{fail()}
}
