import {ready,member,hash} from '../api/member/_auth.js';
import {verifyMemberPlusAccess} from './plus-trial-member-access.mjs';

// Callers must opt into owner access only for existing data reads and deletion.
// The subject always comes from the verified session, never from the request body.
export async function journalPrincipal(request,env,{existingOwner=false}={}){
 const user=await verifiedJournalMember(request,env);
 if(!user)return null;
 const access=await verifyMemberPlusAccess({env,verifiedIdentitySubject:user.id});
 if(access.entitled===true)return {id:user.id,readOnly:false};
 if(access.reason!=='not_entitled')throw Error('Access unavailable');
 if(!existingOwner)return null;
 const vault=await env.DB.prepare('SELECT member_id FROM reflect_vaults WHERE member_id=?').bind(user.id).first();
 return vault?.member_id===user.id?{id:user.id,readOnly:true}:null;
}

async function verifiedJournalMember(request,env){
 if(!ready(env)||typeof env.DB.prepare!=='function')return null;
 const cookies=(request.headers.get('cookie')||'').split(';')
  .filter(part=>part.trim().startsWith('kindelora_session='));
 if(cookies.length!==1)return null;
 const user=await member(request,env);
 if(!user||typeof user.id!=='string'||!user.id||/^(wellbeing-prod-qa-|trial-qa-|reflect-synthetic-)/i.test(user.id))return null;
 // Preview permissions only narrow ordinary session access. Never issue a
 // session, grant PLUS or trust a subject supplied by the client here.
 const origin=new URL(request.url).origin;
 if(origin!==production&&!await previewAccount(env.DB,origin,user))return null;
 return user;
}

// A preview claim needs explicit approval in addition to ordinary trial flags.
// GETs from the same page usually omit Origin. Never relax POST or journal reads.
export async function previewTrialMember(request,env){
 const url=new URL(request.url);
 if(env?.REFLECT_PREVIEW_TRIAL_MODE!=='synthetic-only'||url.origin===production||
    url.search||request.headers.get('sec-fetch-site')!=='same-origin')return null;
 if(request.method==='GET'){
  if(request.headers.has('origin')&&request.headers.get('origin')!==url.origin)return null;
 }else if(request.method!=='POST'||request.headers.get('origin')!==url.origin)return null;
 if(!await permittedPreview(url.origin,env))return null;
 const user=await verifiedJournalMember(request,env);
 if(!user)return null;
 const schema=await env.DB.prepare(`SELECT count(*) AS n FROM sqlite_schema WHERE
  (type='table' AND name IN ('plus_trial_reservations','plus_complimentary_grants'))
  OR (type='trigger' AND tbl_name='plus_trial_reservations' AND name IN
   ('plus_trial_insert_reserved','plus_trial_immutable_terms','plus_trial_state_transition','plus_trial_no_delete'))`).first();
 return schema?.n===6?user:null;
}

// A concurrency check only. The authenticated principal always supplies owner.
export const vaultIdentity=(owner,row)=>hash(JSON.stringify([owner,row.wrapped_key,row.salt,row.iv]));

const production='https://kindelora.pages.dev';
async function previewAccount(db,origin,user){
 if(!/^[a-z0-9_-]{8,128}$/.test(user.id)||user.email_normalized!==user.id+'@example.invalid')return false;
 try{
  const row=await db.prepare(`SELECT a.member_id,p.origin,p.issued_ms,p.expires_ms
   FROM reflect_preview_accounts a JOIN reflect_preview_permit p
    ON p.origin=a.origin AND p.issued_ms=a.issued_ms AND p.expires_ms=a.expires_ms
   WHERE p.singleton=1 AND p.origin=? AND a.member_id=?`).bind(origin,user.id).first();
  return row?.member_id===user.id&&activeWindow(row,origin);
 }catch{return false;}
}
function activeWindow(permit,origin){
 const now=Date.now();
 return permit?.origin===origin&&Number.isSafeInteger(permit.expires_ms)&&
  Number.isSafeInteger(permit.issued_ms)&&permit.issued_ms<=now&&
  permit.expires_ms>now&&permit.expires_ms-permit.issued_ms<=3600000;
}

// A preview needs two independent controls: explicit configuration and a
// short-lived permit in its synthetic DB. Production never needs that table.
export async function journalOrigin(request,env){
 const origin=new URL(request.url).origin;
 if(request.headers.get('origin')!==origin)return false;
 return origin===production||await permittedPreview(origin,env);
}
async function permittedPreview(origin,env){
 if(!/^https:\/\/[a-f0-9]{8}\.kindelora\.pages\.dev$/.test(origin)||
    env?.REFLECT_PREVIEW_MODE!=='synthetic-only'||!env.DB||env.PAYFAST_SANDBOX_DB||env.REPORT_INTAKE_DB)return false;
 try{
  const permit=await env.DB.prepare(
   'SELECT origin,issued_ms,expires_ms FROM reflect_preview_permit WHERE singleton=1 AND origin=?'
  ).bind(origin).first();
  return activeWindow(permit,origin);
 }catch{return false;}
}
