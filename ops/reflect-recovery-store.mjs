// Synthetic reference, not a production recovery or identity service.
import {DatabaseSync} from 'node:sqlite';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const bytes=(x,n)=>Array.isArray(x)&&x.length===n&&Array.from(x).every(b=>Number.isInteger(b)&&b>=0&&b<=255);
export function openRecoveryStore(filename,resolvePrincipal){
  const db=new DatabaseSync(filename);
  db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS recovery(account TEXT PRIMARY KEY, vault TEXT NOT NULL, epoch INTEGER NOT NULL, record TEXT NOT NULL)');
  const get=db.prepare('SELECT vault,epoch,record FROM recovery WHERE account=?');
  const insert=db.prepare('INSERT INTO recovery(account,vault,epoch,record) VALUES(?,?,?,?)');
  function principal(session,write=false){const p=resolvePrincipal(session);if(!p||p.authenticated!==true||!id(p.accountId)||(write&&p.canWrite!==true))throw Error('Access denied');return p.accountId;}
  return Object.freeze({
    read(session){const r=get.get(principal(session));return r?{vault:r.vault,epoch:r.epoch,record:JSON.parse(r.record)}:null;},
    create(session,vault,record){const account=principal(session,true);if(!id(vault)||!record||Object.keys(record).sort().join(',')!=='epoch,iv,version,wrapped'||record.version!==1||record.epoch!==1||!bytes(record.iv,12)||!bytes(record.wrapped,48))throw Error('Invalid recovery record');const encoded=JSON.stringify(record);db.exec('BEGIN IMMEDIATE');try{if(get.get(account))throw Error('Vault already provisioned');insert.run(account,vault,1,encoded);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}},
    close(){db.close();}
  });
}
