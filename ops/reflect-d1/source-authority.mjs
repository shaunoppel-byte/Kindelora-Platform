// Unmounted source-side authority. Never deploy with the vault's public runtime or bindings.
// A separate source-only reference DB holds session digests, not bearer cookies or journal content.
import {ready,member,hash,tokenFrom,originOK,random} from '../../functions/api/member/_auth.js';
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x)&&!x.startsWith('wellbeing-prod-qa-');
const ttl=360000;
export const sourceReferenceSchema=`CREATE TABLE reflect_source_ref(ref_hash TEXT PRIMARY KEY NOT NULL CHECK(length(ref_hash)=64 AND ref_hash NOT GLOB '*[^0-9a-f]*'),subject TEXT NOT NULL,session_hash TEXT NOT NULL CHECK(length(session_hash)=64 AND session_hash NOT GLOB '*[^0-9a-f]*'),expires INTEGER NOT NULL CHECK(typeof(expires)='integer' AND expires BETWEEN 1 AND 9007199254740991));
CREATE INDEX reflect_source_ref_expiry ON reflect_source_ref(expires);`;
export function createSourceAuthority({env,referenceDb,sourceOrigin,now=Date.now,enabled=false}={}){
 if(enabled!==true||!ready(env)||typeof env.DB?.prepare!=='function'||typeof referenceDb?.prepare!=='function'||referenceDb===env.DB||typeof sourceOrigin!=='string'||!sourceOrigin.startsWith('https://')||new URL(sourceOrigin).origin!==sourceOrigin)throw Error('Source authority unavailable');
 const memberDb=env.DB;
 function time(){const t=now();if(!ready(env)||env.DB!==memberDb||!Number.isSafeInteger(t)||t<0||t>Number.MAX_SAFE_INTEGER-ttl)throw Error('Source authority unavailable');return t;}
 const refHash=ref=>hash('kin-reflect-source-ref-v1:'+ref+':'+env.MEMBER_AUTH_PEPPER);
 async function activeSession(subject,digest){
  if(!id(subject)||!hex(digest))throw Error('Source session unavailable');
  const row=await memberDb.prepare('SELECT m.id AS subject,s.expires_at FROM member_sessions s JOIN members m ON m.id=s.member_id WHERE s.token_hash=? AND m.id=? AND s.expires_at>? AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL').bind(digest,subject,new Date(time()).toISOString()).first();
  const expires=Date.parse(row?.expires_at);if(row?.subject!==subject||!Number.isSafeInteger(expires)||expires<=time())throw Error('Source session unavailable');return expires;
 }
 return Object.freeze({
  async sourceReference({request,env:requestEnv,subject}={}){
   const url=new URL(request.url),site=request.headers.get('sec-fetch-site');
   if(requestEnv!==env||!id(subject)||url.origin!==sourceOrigin||url.pathname!=='/api/member/reflect-handoff'||url.search||request.method!=='POST'||!originOK(request)||(site!==null&&site!=='same-origin'))throw Error('Source reference unavailable');
   const cookies=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith('kindelora_session='));
   const token=tokenFrom(request);if(cookies.length!==1||!hex(token))throw Error('Source reference unavailable');
   time();const user=await member(request,env);if(user?.id!==subject)throw Error('Source reference unavailable');
   const digest=await hash(token+env.MEMBER_AUTH_PEPPER),sourceExpires=await activeSession(subject,digest),t=time(),expires=Math.min(t+ttl,sourceExpires);
   if(expires<=t)throw Error('Source reference unavailable');const ref=random();
   const result=await referenceDb.prepare('INSERT INTO reflect_source_ref VALUES(?,?,?,?)').bind(await refHash(ref),subject,digest,expires).run();
   if(result?.success!==true||result?.meta?.changes!==1)throw Error('Source reference unavailable');return ref;
  },
  async verifySourceSession({subject,sourceRef}={}){
   if(!id(subject)||!hex(sourceRef))return null;
   try{const row=await referenceDb.prepare('SELECT subject,session_hash,expires FROM reflect_source_ref WHERE ref_hash=? AND subject=? AND expires>?').bind(await refHash(sourceRef),subject,time()).first();
    if(row?.subject!==subject||!Number.isSafeInteger(row?.expires)||!hex(row?.session_hash))return null;
    const sourceExpires=await activeSession(subject,row.session_hash),expires=Math.min(sourceExpires,row.expires);if(expires<=time())return null;
    return Object.freeze({subject,sourceRef,active:true,expires});
   }catch{return null;}
  }
 });
}
