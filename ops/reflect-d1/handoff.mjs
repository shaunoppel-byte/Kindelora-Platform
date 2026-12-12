// Isolated one-time exchange primitive; not an HTTP endpoint or session issuer.
export const handoffSchema=`CREATE TABLE reflect_handoff(code_hash TEXT PRIMARY KEY,subject TEXT NOT NULL,challenge TEXT NOT NULL,audience TEXT NOT NULL,expires INTEGER NOT NULL)`;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!x.startsWith('wellbeing-prod-qa-');
const encode=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
export const proof=async value=>encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))));
export function createHandoff({db,audience,verifyActive,now=Date.now,enabled=false}){
 if(enabled!==true||typeof db?.prepare!=='function'||typeof verifyActive!=='function'||typeof audience!=='string'||new URL(audience).origin!==audience||!audience.startsWith('https://'))throw Error('Exchange unavailable');
 const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
 return Object.freeze({async issue({subject,challenge,origin}){
  // subject must be derived from an authenticated member-origin POST by the caller.
  if(!id(subject)||!hex(challenge)||origin!==audience||await verifyActive(subject)!==true)throw Error('Exchange unavailable');
  const code=encode(crypto.getRandomValues(new Uint8Array(32))),hash=await proof(code),expires=now()+60000;
  const r=await stmt('INSERT INTO reflect_handoff(code_hash,subject,challenge,audience,expires) VALUES(?,?,?,?,?)',hash,subject,challenge,audience,expires).run();
  if(r?.success!==true||r?.meta?.changes!==1)throw Error('Exchange unavailable');return code;
 },async consume({code,verifier,origin}){
  if(!hex(code)||!hex(verifier)||origin!==audience)throw Error('Exchange unavailable');
  const [hash,challenge]=await Promise.all([proof(code),proof(verifier)]);
  const row=await stmt('DELETE FROM reflect_handoff WHERE code_hash=? AND challenge=? AND audience=? AND expires>? RETURNING subject',hash,challenge,audience,now()).first();
  if(!id(row?.subject)||await verifyActive(row.subject)!==true)throw Error('Exchange unavailable');
  return Object.freeze({subject:row.subject});
 }});
}
