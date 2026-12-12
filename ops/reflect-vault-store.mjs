// Synthetic Node SQLite reference only. No production routes, session validation or cryptographic verification.
import { DatabaseSync } from 'node:sqlite';
const id = x => typeof x === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(x);
const rev = x => Number.isSafeInteger(x) && x >= 0;
function normalize(e) {
  const bytes = (a,min,max) => Array.isArray(a) && a.length>=min && a.length<=max && Array.from(a).every(x=>Number.isInteger(x)&&x>=0&&x<=255);
  if (!e || Object.keys(e).sort().join(',')!=='ciphertext,iv,revision,version' || e.version!==1 || !rev(e.revision) || e.revision===0 || !bytes(e.iv,12,12) || !bytes(e.ciphertext,17,60016)) throw Error('Invalid encrypted envelope');
  return JSON.stringify({version:1,revision:e.revision,iv:[...e.iv],ciphertext:[...e.ciphertext]});
}
export function openSyntheticStore(filename, resolvePrincipal) {
  if (typeof resolvePrincipal!=='function') throw Error('Missing principal resolver');
  const db=new DatabaseSync(filename);
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS entries(account TEXT NOT NULL, entry TEXT NOT NULL, revision INTEGER NOT NULL, envelope TEXT, deleted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(account,entry));`);
  const lookup=db.prepare('SELECT revision,envelope,deleted FROM entries WHERE account=? AND entry=?');
  const put=db.prepare('INSERT INTO entries(account,entry,revision,envelope,deleted) VALUES(?,?,?,?,0) ON CONFLICT(account,entry) DO UPDATE SET revision=excluded.revision,envelope=excluded.envelope');
  const erase=db.prepare('UPDATE entries SET envelope=NULL,deleted=1 WHERE account=? AND entry=?');
  const all=db.prepare('SELECT entry,revision,envelope FROM entries WHERE account=? AND deleted=0 ORDER BY entry');
  function principal(session,write=false) {
    const p=resolvePrincipal(session);
    if (!p || p.authenticated!==true || !id(p.accountId) || (write && p.canWrite!==true)) throw Error('Access denied');
    return p.accountId;
  }
  function tx(fn) { db.exec('BEGIN IMMEDIATE'); try { const result=fn(); db.exec('COMMIT'); return result; } catch(e) { db.exec('ROLLBACK'); throw e; } }
  function entryKey(entry) { if(!id(entry)) throw Error('Invalid entry'); }
  return Object.freeze({
    save(session,entry,expectedRevision,envelope) {
      const account=principal(session,true); entryKey(entry);
      if(!rev(expectedRevision)) throw Error('Invalid expected revision');
      const encoded=normalize(envelope), incoming=JSON.parse(encoded).revision;
      if(incoming<=expectedRevision) throw Error('Revision must advance');
      return tx(()=>{
        const current=lookup.get(account,entry);
        if(current?.deleted) throw Error('Entry deleted');
        if(current?.revision===incoming && current.envelope===encoded) return {revision:incoming,replayed:true};
        if((current?.revision??0)!==expectedRevision) throw Error('Revision conflict');
        put.run(account,entry,incoming,encoded); return {revision:incoming,replayed:false};
      });
    },
    read(session,entry) {
      const account=principal(session); entryKey(entry); const row=lookup.get(account,entry);
      return row&&!row.deleted?JSON.parse(row.envelope):null;
    },
    exportEncrypted(session) { const account=principal(session); return all.all(account).map(r=>({entry:r.entry,envelope:JSON.parse(r.envelope)})); },
    remove(session,entry,expectedRevision) {
      const account=principal(session); entryKey(entry); if(!rev(expectedRevision)||expectedRevision===0) throw Error('Invalid expected revision');
      return tx(()=>{ const row=lookup.get(account,entry); if(!row||row.revision!==expectedRevision) throw Error('Revision conflict'); if(!row.deleted) erase.run(account,entry); return {deleted:true}; });
    },
    close(){db.close();}
  });
}
