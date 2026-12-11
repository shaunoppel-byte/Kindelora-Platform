// Isolated asynchronous D1-shaped reference. Trusted server adapters only; no HTTP route or real deployment.
export function createD1CiphertextStore({db,readAuthority,maxRecords=1000}={}){
 const fail=()=>{throw Error("vault storage unavailable")};
 const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 const rev=x=>Number.isSafeInteger(x)&&x>=0;
 const hex=(x,min,max)=>typeof x==="string"&&x.length>=min&&x.length<=max&&x.length%2===0&&/^[0-9a-f]+$/.test(x);
 const exact=(o,keys)=>o&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
 if(!db||typeof db.prepare!=="function"||typeof readAuthority!=="function"||!Number.isSafeInteger(maxRecords)||maxRecords<1||maxRecords>1000)fail();
 let binding=null,closed=false,busy=false;
 const lock=()=>{closed=true;binding=null};
 async function authority(write=false){
  if(closed)fail();let a;
  try{a=await readAuthority()}catch{lock();fail()}
  if(closed)fail();
  if(!a||a.authenticated!==true||!id(a.subject)||!id(a.vaultId)||!id(a.sessionId)||typeof a.entitled!=="boolean"){lock();fail()}
  const next=JSON.stringify([a.subject,a.vaultId,a.sessionId]);
  if(binding===null)binding=next;else if(binding!==next){lock();fail()}
  if(write&&!a.entitled)fail();
  return a.vaultId;
 }
 async function operation(write,fn){
  if(closed||busy)fail();busy=true;
  try{const v=await authority(write);const result=await fn(v);await authority(write);return result}
  catch{fail()}finally{busy=false}
 }
 const query=(sql,args)=>db.prepare(sql).bind(...args);
 const changed=async(sql,args)=>{const r=await query(sql,args).run();if(r?.success!==true||r.meta?.changes!==1)fail()};
 function envelope(e,v,entryId,revision){
  if(!exact(e,["version","algorithm","vaultId","entryId","revision","keyVersion","iv","ciphertext"])||e.version!==1||e.algorithm!=="AES-256-GCM"||e.vaultId!==v||e.entryId!==entryId||e.revision!==revision||e.keyVersion!==1||!hex(e.iv,24,24)||!hex(e.ciphertext,34,120032))fail();
  return Object.freeze({...e});
 }
 function recovery(r,v){
  if(!exact(r,["version","vaultId","keyVersion","iv","wrapped"])||r.version!==1||r.vaultId!==v||r.keyVersion!==1||!hex(r.iv,24,24)||!hex(r.wrapped,96,96))fail();
  return Object.freeze({...r});
 }
 const put=(o)=>operation(true,async v=>{
  if(!exact(o,["entryId","expectedRevision","envelope"])||!id(o.entryId)||!rev(o.expectedRevision)||!rev(o.expectedRevision+1))fail();
  const {entryId,expectedRevision}=o,e=envelope(o.envelope,v,entryId,expectedRevision+1);
  // Single statements enforce CAS and require the matching wrapped key.
  if(expectedRevision===0)await changed("INSERT INTO reflect_envelopes(vault_id,entry_id,revision,deleted,key_version,iv,ciphertext) SELECT ?,?,1,0,1,?,? WHERE EXISTS (SELECT 1 FROM reflect_recovery_records WHERE vault_id=? AND key_version=1) AND (SELECT count(*) FROM reflect_envelopes WHERE vault_id=?)<? ON CONFLICT(vault_id,entry_id) DO NOTHING",[v,entryId,e.iv,e.ciphertext,v,v,maxRecords]);
  else await changed("UPDATE reflect_envelopes SET revision=?,iv=?,ciphertext=? WHERE vault_id=? AND entry_id=? AND revision=? AND deleted=0 AND key_version=1 AND EXISTS (SELECT 1 FROM reflect_recovery_records WHERE vault_id=? AND key_version=1)",[e.revision,e.iv,e.ciphertext,v,entryId,expectedRevision,v]);
  return Object.freeze({entryId,revision:e.revision});
 });
 const get=entryId=>operation(false,async v=>{
  if(!id(entryId))fail();const r=await query("SELECT vault_id,entry_id,revision,key_version,iv,ciphertext FROM reflect_envelopes WHERE vault_id=? AND entry_id=? AND deleted=0",[v,entryId]).first();
  if(!r||!rev(r.revision)||r.revision===0)fail();
  return envelope({version:1,algorithm:"AES-256-GCM",vaultId:r.vault_id,entryId:r.entry_id,revision:r.revision,keyVersion:r.key_version,iv:r.iv,ciphertext:r.ciphertext},v,entryId,r.revision);
 });
 const list=(o={})=>operation(false,async v=>{
  if(!o||Object.keys(o).some(k=>!["afterId","limit"].includes(k)))fail();
  const {afterId=null,limit=25}=o;if((afterId!==null&&!id(afterId))||!Number.isSafeInteger(limit)||limit<1||limit>25)fail();
  const r=await query("SELECT entry_id,revision FROM reflect_envelopes WHERE vault_id=? AND deleted=0 AND entry_id>? ORDER BY entry_id LIMIT ?",[v,afterId??"",limit+1]).all();
  if(r?.success!==true||!Array.isArray(r.results)||r.results.length>limit+1)fail();
  let prev=afterId??"";const rows=r.results.map(x=>{if(!exact(x,["entry_id","revision"])||!id(x.entry_id)||x.entry_id<=prev||!rev(x.revision)||x.revision===0)fail();prev=x.entry_id;return Object.freeze({entryId:x.entry_id,revision:x.revision})});
  const items=Object.freeze(rows.slice(0,limit));return Object.freeze({items,nextAfterId:rows.length>limit?items.at(-1).entryId:null});
 });
 const remove=o=>operation(false,async v=>{
  if(!exact(o,["entryId","expectedRevision","confirmed"])||!id(o.entryId)||!rev(o.expectedRevision)||o.expectedRevision<1||!rev(o.expectedRevision+1)||o.confirmed!==true)fail();
  await changed("UPDATE reflect_envelopes SET revision=revision+1,deleted=1,key_version=NULL,iv=NULL,ciphertext=NULL WHERE vault_id=? AND entry_id=? AND revision=? AND deleted=0",[v,o.entryId,o.expectedRevision]);return Object.freeze({entryId:o.entryId,deleted:true});
 });
 const saveRecovery=o=>operation(true,async v=>{
  const r=recovery(o,v);
  await changed("INSERT INTO reflect_recovery_records(vault_id,key_version,iv,wrapped) VALUES (?,1,?,?) ON CONFLICT(vault_id,key_version) DO NOTHING",[v,r.iv,r.wrapped]);return Object.freeze({keyVersion:1});
 });
 const getRecovery=()=>operation(false,async v=>{
  const r=await query("SELECT vault_id,key_version,iv,wrapped FROM reflect_recovery_records WHERE vault_id=? AND key_version=1",[v]).first();if(!r)fail();
  return recovery({version:1,vaultId:r.vault_id,keyVersion:r.key_version,iv:r.iv,wrapped:r.wrapped},v);
 });
 return Object.freeze({put,get,list,remove,saveRecovery,getRecovery,lock});
}
