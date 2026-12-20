import {ready,member,hash} from '../api/member/_auth.js';
import {verifyMemberPlusAccess} from './plus-trial-member-access.mjs';

// Callers must opt into owner access only for existing data reads and deletion.
// The subject always comes from the verified session, never from the request body.
export async function journalPrincipal(request,env,{existingOwner=false}={}){
 if(!ready(env)||typeof env.DB.prepare!=='function')return null;
 const cookies=(request.headers.get('cookie')||'').split(';')
  .filter(part=>part.trim().startsWith('kindelora_session='));
 if(cookies.length!==1)return null;
 const user=await member(request,env);
 if(!user||typeof user.id!=='string'||!user.id||/^(wellbeing-prod-qa-|trial-qa-|reflect-synthetic-)/i.test(user.id))return null;
 const access=await verifyMemberPlusAccess({env,verifiedIdentitySubject:user.id});
 if(access.entitled===true)return {id:user.id,readOnly:false};
 if(access.reason!=='not_entitled')throw Error('Access unavailable');
 if(!existingOwner)return null;
 const vault=await env.DB.prepare('SELECT member_id FROM reflect_vaults WHERE member_id=?').bind(user.id).first();
 return vault?.member_id===user.id?{id:user.id,readOnly:true}:null;
}

// A concurrency check only. The authenticated principal always supplies owner.
export const vaultIdentity=(owner,row)=>hash(JSON.stringify([owner,row.wrapped_key,row.salt,row.iv]));

// A preview needs two independent controls: explicit configuration and a
// short-lived permit in its synthetic DB. Production never needs that table.
export async function journalOrigin(request,env){
 const origin=new URL(request.url).origin;
 if(request.headers.get('origin')!==origin)return false;
 if(origin==='https://kindelora.pages.dev')return true;
 if(!/^https:\/\/[a-f0-9]{8}\.kindelora\.pages\.dev$/.test(origin)||
    env?.REFLECT_PREVIEW_MODE!=='synthetic-only'||!env.DB||env.PAYFAST_SANDBOX_DB||env.REPORT_INTAKE_DB)return false;
 try{
  const permit=await env.DB.prepare(
   'SELECT origin,issued_ms,expires_ms FROM reflect_preview_permit WHERE singleton=1 AND origin=?'
  ).bind(origin).first();
  const now=Date.now();
  return permit?.origin===origin&&Number.isSafeInteger(permit.expires_ms)&&
   Number.isSafeInteger(permit.issued_ms)&&permit.issued_ms<=now&&
   permit.expires_ms>now&&permit.expires_ms-permit.issued_ms<=3600000;
 }catch{return false;}
}
