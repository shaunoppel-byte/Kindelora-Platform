// Unmounted Phase 2A session-bound exchange. No production authentication or DB binding.
// sourceRef is an opaque non-credential reference issued by a trusted source authority.
import {proof} from './handoff.mjs';
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!x.startsWith('wellbeing-prod-qa-');
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
export const sessionSchema=`CREATE TABLE reflect_handoff_v2(code_hash TEXT PRIMARY KEY NOT NULL CHECK(length(code_hash)=64 AND code_hash NOT GLOB '*[^0-9a-f]*'),subject TEXT NOT NULL,source_ref TEXT NOT NULL CHECK(length(source_ref)=64 AND source_ref NOT GLOB '*[^0-9a-f]*'),challenge TEXT NOT NULL CHECK(length(challenge)=64 AND challenge NOT GLOB '*[^0-9a-f]*'),audience TEXT NOT NULL,expires INTEGER NOT NULL CHECK(typeof(expires)='integer' AND expires BETWEEN 1 AND 9007199254740991));
CREATE TABLE reflect_session(token_hash TEXT PRIMARY KEY NOT NULL CHECK(length(token_hash)=64 AND token_hash NOT GLOB '*[^0-9a-f]*'),subject TEXT NOT NULL,source_ref TEXT NOT NULL CHECK(length(source_ref)=64 AND source_ref NOT GLOB '*[^0-9a-f]*'),audience TEXT NOT NULL,expires INTEGER NOT NULL CHECK(typeof(expires)='integer' AND expires BETWEEN 1 AND 9007199254740991));
CREATE INDEX reflect_session_expiry ON reflect_session(expires);
CREATE INDEX reflect_handoff_v2_expiry ON reflect_handoff_v2(expires);`;
export function createVaultSessions({db,audience,verifySourceSession,now=Date.now,enabled=false}={}){
 if(enabled!==true||typeof db?.prepare!=='function'||typeof verifySourceSession!=='function'||typeof audience!=='string'||!audience.startsWith('https://')||new URL(audience).origin!==audience)throw Error('Session unavailable');
 const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
 const time=()=>{const t=now();if(!Number.isSafeInteger(t)||t<0||t>Number.MAX_SAFE_INTEGER-300000)throw Error('Session unavailable');return t;};
 async function authority(subject,sourceRef){
  if(!id(subject)||!hex(sourceRef))throw Error('Session unavailable');
  const s=await verifySourceSession({subject,sourceRef});const t=time();
  if(s?.active!==true||s.subject!==subject||s.sourceRef!==sourceRef||!Number.isSafeInteger(s.expires)||s.expires<=t)throw Error('Session unavailable');return s.expires;
 }
 function inserted(r){if(r?.success!==true||r?.meta?.changes!==1)throw Error('Session unavailable');}
 return Object.freeze({
  async issue({subject,sourceRef,challenge,origin}={}){
   if(!hex(challenge)||origin!==audience)throw Error('Session unavailable');
   const sourceExpiry=await authority(subject,sourceRef),t=time(),expires=Math.min(t+60000,sourceExpiry);if(expires<=t)throw Error('Session unavailable');
   const code=random();inserted(await stmt('INSERT INTO reflect_handoff_v2 VALUES(?,?,?,?,?,?)',await proof(code),subject,sourceRef,challenge,audience,expires).run());return code;
  },
  async redeem({code,verifier,origin}={}){
   if(!hex(code)||!hex(verifier)||origin!==audience)throw Error('Session unavailable');
   const [hash,challenge]=await Promise.all([proof(code),proof(verifier)]);
   const row=await stmt('DELETE FROM reflect_handoff_v2 WHERE code_hash=? AND challenge=? AND audience=? AND expires>? RETURNING subject,source_ref',hash,challenge,audience,time()).first();
   const sourceExpiry=await authority(row?.subject,row?.source_ref),t=time(),expires=Math.min(t+300000,sourceExpiry);if(expires<=t)throw Error('Session unavailable');
   const token=random();inserted(await stmt('INSERT INTO reflect_session VALUES(?,?,?,?,?)',await proof(token),row.subject,row.source_ref,audience,expires).run());return {token,expires};
  },
  async authenticate({token,origin}={}){
   if(!hex(token)||origin!==audience)return null;
   try{const hash=await proof(token),row=await stmt('SELECT subject,source_ref,expires FROM reflect_session WHERE token_hash=? AND audience=? AND expires>?',hash,audience,time()).first();if(!row)return null;
    await authority(row.subject,row.source_ref);if(row.expires<=time())return null;
    // Recheck local revocation after asynchronous source validation.
    const present=await stmt('SELECT 1 AS active FROM reflect_session WHERE token_hash=? AND audience=? AND expires>?',hash,audience,time()).first();
    if(present?.active!==1)return null;return Object.freeze({id:row.subject,authenticated:true,verified:true,active:true,kind:'member'});
   }catch{return null;}
  },
  async revoke({token,origin}={}){
   if(!hex(token)||origin!==audience)throw Error('Session unavailable');
   const r=await stmt('DELETE FROM reflect_session WHERE token_hash=? AND audience=?',await proof(token),audience).run();if(r?.success!==true||![0,1].includes(r?.meta?.changes))throw Error('Session unavailable');return true;
  }
 });
}
