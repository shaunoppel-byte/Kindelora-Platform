// Isolated reference adapter. Requires trusted server callers and primary-consistent reads.
export function createD1IdentityStore({db,clock,issuer,audience}={}){
 const fail=()=>{throw Error("identity storage unavailable")};
 const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 const proof=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{43}$/.test(x);
 const exact=(o,keys)=>o&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
 const origin=x=>typeof x==="string"&&x.length<=255&&/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(x);
 if(!db||typeof db.prepare!=="function"||typeof clock!=="function"||!origin(issuer)||!origin(audience)||issuer===audience)fail();
 const now=()=>{const t=clock();if(!Number.isSafeInteger(t)||t<0||t>Number.MAX_SAFE_INTEGER-900000)fail();return t};
 const scope=r=>r.issuer===issuer&&r.audience===audience;
 const owner=r=>scope(r)&&id(r.subject)&&!r.subject.startsWith("wellbeing-prod-qa-")&&id(r.vaultId)&&id(r.mainSessionId);
 const expiry=(r,t,max)=>Number.isSafeInteger(r.expiresAt)&&r.expiresAt>t&&r.expiresAt<=t+max;
 const sql=(q,args)=>db.prepare(q).bind(...args);
 const mutate=async(q,args)=>{const r=await sql(q,args).run();if(r?.success!==true||![0,1].includes(r.meta?.changes))fail();return r.meta.changes===1};
 const handoffFields=["digest","issuer","audience","challenge","transactionId","subject","vaultId","mainSessionId","expiresAt"];
 const sessionFields=["tokenHash","sessionId","issuer","audience","subject","vaultId","mainSessionId","expiresAt"];
 const handoff=r=>exact(r,handoffFields)&&hex(r.digest)&&proof(r.challenge)&&hex(r.transactionId)&&owner(r);
 const session=r=>exact(r,sessionFields)&&hex(r.tokenHash)&&hex(r.sessionId)&&owner(r);
 const putHandoff=async r=>{const t=now();if(!handoff(r)||!expiry(r,t,60000))fail();return mutate("INSERT INTO reflect_handoffs VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(digest) DO NOTHING",[r.digest,r.issuer,r.audience,r.challenge,r.transactionId,r.subject,r.vaultId,r.mainSessionId,r.expiresAt])};
 const consumeHandoff=async q=>{
  const t=now();if(!exact(q,["digest","issuer","audience","challenge","transactionId","now"])||!scope(q)||!hex(q.digest)||!proof(q.challenge)||!hex(q.transactionId)||!Number.isSafeInteger(q.now)||q.now<0||q.now>t)fail();
  const r=await sql("DELETE FROM reflect_handoffs WHERE digest=? AND issuer=? AND audience=? AND challenge=? AND transaction_id=? AND expires_at>? RETURNING digest,issuer,audience,challenge,transaction_id AS transactionId,subject,vault_id AS vaultId,main_session_id AS mainSessionId,expires_at AS expiresAt",[q.digest,issuer,audience,q.challenge,q.transactionId,t]).first();
  if(r===null)return null;if(!handoff(r)||!expiry(r,now(),60000)||r.digest!==q.digest||r.challenge!==q.challenge||r.transactionId!==q.transactionId)fail();return Object.freeze({...r});
 };
 const putSession=async r=>{const t=now();if(!session(r)||!expiry(r,t,900000))fail();return mutate("INSERT INTO reflect_vault_sessions VALUES (?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING",[r.tokenHash,r.sessionId,r.issuer,r.audience,r.subject,r.vaultId,r.mainSessionId,r.expiresAt])};
 const getSession=async h=>{if(!hex(h))fail();const r=await sql("SELECT token_hash AS tokenHash,session_id AS sessionId,issuer,audience,subject,vault_id AS vaultId,main_session_id AS mainSessionId,expires_at AS expiresAt FROM reflect_vault_sessions WHERE token_hash=? AND issuer=? AND audience=? AND expires_at>?",[h,issuer,audience,now()]).first();if(r===null)return null;if(!session(r)||r.tokenHash!==h||!expiry(r,now(),900000))fail();return Object.freeze({...r})};
 const revokeSession=async h=>{if(!hex(h))fail();await mutate("DELETE FROM reflect_vault_sessions WHERE token_hash=? AND issuer=? AND audience=?",[h,issuer,audience]);return true};
 return Object.freeze({putHandoff,consumeHandoff,putSession,getSession,revokeSession});
}
