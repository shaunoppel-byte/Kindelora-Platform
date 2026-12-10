// Node SQLite reference adapter for synthetic fixtures only. Not a D1 service or authentication provider.
export function createDurableVaultStore({db,readAuthority,maxRecords=1000}={}){
 const fail=()=>{throw Error("vault operation rejected")};
 const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 const rev=x=>Number.isSafeInteger(x)&&x>=0;
 const hex=(x,min,max)=>typeof x==="string"&&x.length>=min&&x.length<=max&&x.length%2===0&&/^[0-9a-f]+$/.test(x);
 if(!db||typeof db.prepare!=="function"||typeof readAuthority!=="function"||!Number.isSafeInteger(maxRecords)||maxRecords<1||maxRecords>10000)fail();
 let binding=null,closed=false;
 function auth({write=false,unlock=true}={}){
  if(closed)fail();
  let a;try{a=readAuthority()}catch{closed=true;fail()}
  if(!a||a.authenticated!==true||!id(a.vaultId)||!id(a.sessionId)){closed=true;fail()}
  const next=JSON.stringify([a.vaultId,a.sessionId]);
  if(binding===null)binding=next;else if(binding!==next){closed=true;fail()}
  if((unlock&&a.unlocked!==true)||(write&&a.entitled!==true))fail();
  return a.vaultId;
 }
 auth({unlock:false});
 const lock=()=>{closed=true;binding=null};
 const rowEnvelope=r=>Object.freeze({version:1,algorithm:"AES-256-GCM",vaultId:r.vault_id,entryId:r.entry_id,revision:r.revision,keyVersion:r.key_version,iv:r.iv,ciphertext:r.ciphertext});
 function put({entryId,expectedRevision,envelope}={}){
  const v=auth({write:true});
  if(!id(entryId)||!rev(expectedRevision)||!rev(expectedRevision+1))fail();
  const e=envelope,fields=["version","algorithm","vaultId","entryId","revision","keyVersion","iv","ciphertext"];
  if(!e||Object.keys(e).length!==fields.length||!fields.every(f=>Object.hasOwn(e,f))||e.version!==1||e.algorithm!=="AES-256-GCM"||e.vaultId!==v||e.entryId!==entryId||e.revision!==expectedRevision+1||!rev(e.keyVersion)||e.keyVersion<1||!hex(e.iv,24,24)||!hex(e.ciphertext,34,120032))fail();
  let result;
  if(expectedRevision===0)result=db.prepare("INSERT INTO reflect_envelopes(vault_id,entry_id,revision,deleted,key_version,iv,ciphertext) SELECT ?,?,1,0,?,?,? WHERE (SELECT count(*) FROM reflect_envelopes WHERE vault_id=?)<? ON CONFLICT(vault_id,entry_id) DO NOTHING").run(v,entryId,e.keyVersion,e.iv,e.ciphertext,v,maxRecords);
  else result=db.prepare("UPDATE reflect_envelopes SET revision=?,key_version=?,iv=?,ciphertext=? WHERE vault_id=? AND entry_id=? AND revision=? AND deleted=0").run(e.revision,e.keyVersion,e.iv,e.ciphertext,v,entryId,expectedRevision);
  if(result.changes!==1)fail();
  return Object.freeze({entryId,revision:e.revision});
 }
 function get(entryId){
  const v=auth();if(!id(entryId))fail();
  const r=db.prepare("SELECT * FROM reflect_envelopes WHERE vault_id=? AND entry_id=? AND deleted=0").get(v,entryId);
  if(!r)fail();return rowEnvelope(r);
 }
 function list({afterId=null,limit=25}={}){
  const v=auth();if((afterId!==null&&!id(afterId))||!Number.isSafeInteger(limit)||limit<1||limit>100)fail();
  const rows=db.prepare("SELECT * FROM reflect_envelopes WHERE vault_id=? AND deleted=0 AND entry_id>? ORDER BY entry_id LIMIT ?").all(v,afterId??"",limit+1);
  const items=Object.freeze(rows.slice(0,limit).map(r=>Object.freeze({entryId:r.entry_id,revision:r.revision,envelope:rowEnvelope(r)})));
  return Object.freeze({items,nextAfterId:rows.length>limit?items.at(-1).entryId:null});
 }
 function remove({entryId,expectedRevision,confirmed}={}){
  const v=auth();if(!id(entryId)||!rev(expectedRevision)||expectedRevision<1||!rev(expectedRevision+1)||confirmed!==true)fail();
  const r=db.prepare("UPDATE reflect_envelopes SET revision=revision+1,deleted=1,key_version=NULL,iv=NULL,ciphertext=NULL WHERE vault_id=? AND entry_id=? AND revision=? AND deleted=0").run(v,entryId,expectedRevision);
  if(r.changes!==1)fail();return Object.freeze({entryId,deleted:true});
 }
 function saveRecovery(record){
  const v=auth({write:true});const f=["version","vaultId","keyVersion","iv","wrapped"];
  if(!record||Object.keys(record).length!==f.length||!f.every(k=>Object.hasOwn(record,k))||record.version!==1||record.vaultId!==v||!rev(record.keyVersion)||record.keyVersion!==1||!hex(record.iv,24,24)||!hex(record.wrapped,96,96))fail();
  const r=db.prepare("INSERT INTO reflect_recovery_records(vault_id,key_version,iv,wrapped) VALUES (?,?,?,?) ON CONFLICT(vault_id,key_version) DO NOTHING").run(v,record.keyVersion,record.iv,record.wrapped);
  if(r.changes!==1)fail();return Object.freeze({keyVersion:record.keyVersion});
 }
 function getRecovery(keyVersion=1){
  const v=auth({unlock:false});if(!rev(keyVersion)||keyVersion!==1)fail();
  const r=db.prepare("SELECT * FROM reflect_recovery_records WHERE vault_id=? AND key_version=?").get(v,keyVersion);
  if(!r)fail();return Object.freeze({version:1,vaultId:v,keyVersion:r.key_version,iv:r.iv,wrapped:r.wrapped});
 }
 return Object.freeze({put,get,list,remove,saveRecovery,getRecovery,lock});
}
