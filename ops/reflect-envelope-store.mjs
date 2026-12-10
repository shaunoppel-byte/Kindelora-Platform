// Synthetic in-memory storage contract. Not durable, authenticated, or cryptographic validation.
export function createSyntheticEnvelopeStore({readAuthority,maxRecords=1000}={}){
 const fail=()=>{throw Error("vault operation rejected")};
 const validId=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 const rev=x=>Number.isSafeInteger(x)&&x>=0;
 if(typeof readAuthority!=="function"||!Number.isSafeInteger(maxRecords)||maxRecords<1||maxRecords>10000)fail();
 const vaults=new Map();
 function auth(write=false){
  let a;try{a=readAuthority()}catch{fail()}
  if(!a||a.authenticated!==true||a.unlocked!==true||!validId(a.vaultId)||!validId(a.sessionId)||(write&&a.entitled!==true))fail();
  return a.vaultId;
 }
 const getMap=id=>vaults.get(id);
 function copyEnvelope(e,vaultId,entryId,revision){
  const fields=["version","algorithm","vaultId","entryId","revision","keyVersion","iv","ciphertext"];
  if(!e||Object.keys(e).length!==fields.length||!fields.every(f=>Object.hasOwn(e,f))||e.version!==1||e.algorithm!=="AES-256-GCM"||e.vaultId!==vaultId||e.entryId!==entryId||e.revision!==revision||!rev(e.keyVersion)||e.keyVersion<1||typeof e.iv!=="string"||!/^[0-9a-f]{24}$/.test(e.iv)||typeof e.ciphertext!=="string"||e.ciphertext.length<34||e.ciphertext.length>120032||e.ciphertext.length%2||!/^[0-9a-f]+$/.test(e.ciphertext))fail();
  return Object.freeze(Object.fromEntries(fields.map(f=>[f,e[f]])));
 }
 function put({entryId,expectedRevision,envelope}={}){
  const v=auth(true);
  if(!validId(entryId)||!rev(expectedRevision)||!rev(expectedRevision+1))fail();
  let m=getMap(v);const existing=m?.get(entryId);
  if(existing?.deleted===true||(existing?.revision??0)!==expectedRevision)fail();
  if(!existing&&(m?.size??0)>=maxRecords)fail();
  const next=copyEnvelope(envelope,v,entryId,expectedRevision+1);
  if(!m){m=new Map();vaults.set(v,m)}
  m.set(entryId,Object.freeze({revision:next.revision,envelope:next}));
  return Object.freeze({entryId,revision:next.revision});
 }
 function get(entryId){
  const v=auth();
  if(!validId(entryId))fail();
  const r=getMap(v)?.get(entryId);
  if(!r||r.deleted)fail();
  return r.envelope;
 }
 function list({afterId=null,limit=25}={}){
  const v=auth();
  if((afterId!==null&&!validId(afterId))||!Number.isSafeInteger(limit)||limit<1||limit>100)fail();
  const sorted=[...(getMap(v)??new Map()).entries()].filter(([id,r])=>!r.deleted&&(afterId===null||id>afterId)).sort(([a],[b])=>a<b?-1:a>b?1:0);
  const items=Object.freeze(sorted.slice(0,limit).map(([id,r])=>Object.freeze({entryId:id,revision:r.revision,envelope:r.envelope})));
  return Object.freeze({items,nextAfterId:sorted.length>limit?items[items.length-1].entryId:null});
 }
 function remove({entryId,expectedRevision,confirmed}={}){
  const v=auth();
  if(!validId(entryId)||!rev(expectedRevision)||confirmed!==true||!rev(expectedRevision+1))fail();
  const m=getMap(v),r=m?.get(entryId);
  if(!r||r.deleted||r.revision!==expectedRevision)fail();
  m.set(entryId,Object.freeze({revision:expectedRevision+1,deleted:true}));
  return Object.freeze({entryId,deleted:true});
 }
 return Object.freeze({put,get,list,remove});
}
