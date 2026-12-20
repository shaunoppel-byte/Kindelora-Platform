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
