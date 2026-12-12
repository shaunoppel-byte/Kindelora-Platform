// Dedicated vault storage candidate. Subject and database are trusted server inputs.
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const bytes=(x,n)=>Array.isArray(x)&&x.length===n&&Array.from(x).every(b=>Number.isInteger(b)&&b>=0&&b<=255);
const equal=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
export function createRecoveryAdapter({db,subject,enabled=false}){
 if(enabled!==true||!id(subject)||typeof db?.prepare!=='function')throw Error('Storage unavailable');
 const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
 async function read(){const r=await stmt('SELECT vault,epoch,wrap_iv,wrapped_key FROM reflect_vault WHERE owner=?',subject).first();if(r===null)return null;if(!id(r?.vault)||r.epoch!==1||!bytes(r.wrap_iv,12)||!bytes(r.wrapped_key,48))throw Error('Invalid recovery record');return {vault:r.vault,epoch:1,record:{version:1,epoch:1,iv:[...r.wrap_iv],wrapped:[...r.wrapped_key]}};}
 return Object.freeze({read,async create(vault,record){
  if(!id(vault)||!record||Object.keys(record).sort().join(',')!=='epoch,iv,version,wrapped'||record.version!==1||record.epoch!==1||!bytes(record.iv,12)||!bytes(record.wrapped,48))throw Error('Invalid recovery record');
  const iv=[...record.iv],wrapped=[...record.wrapped];
  const r=await stmt('INSERT INTO reflect_vault(owner,vault,epoch,wrap_iv,wrapped_key) VALUES(?,?,1,?,?) ON CONFLICT(owner) DO NOTHING',subject,vault,Uint8Array.from(iv),Uint8Array.from(wrapped)).run();
  if(r?.success!==true||![0,1].includes(r?.meta?.changes))throw Error('Setup acknowledgement unavailable');
  if(r.meta.changes===1)return {created:true,replayed:false};
  const prior=await read();if(prior?.vault===vault&&equal(prior.record.iv,iv)&&equal(prior.record.wrapped,wrapped))return {created:true,replayed:true};
  throw Error('Vault already provisioned');
 }});
}
