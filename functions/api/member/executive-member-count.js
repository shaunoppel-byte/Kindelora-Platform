import {reply,ready,member} from './_auth.js';
export async function onRequestGet({request,env}){
 try{
 if(!ready(env)||typeof env.FINANCE_OWNER_MEMBER_ID!=='string'||!env.FINANCE_OWNER_MEMBER_ID.trim())return reply({ok:false,error:'finance_unavailable'},503);
 const user=await member(request,env);
 if(!user)return reply({ok:false,error:'authentication_required'},401);
 if(user.id!==env.FINANCE_OWNER_MEMBER_ID)return reply({ok:false,error:'forbidden'},403);
 const row=await env.DB.prepare("SELECT COUNT(*) AS total, COUNT(CASE WHEN id<>? AND disabled_at IS NULL THEN 1 END) AS non_owner_enabled, COUNT(CASE WHEN id<>? AND disabled_at IS NULL AND email_verified_at IS NOT NULL THEN 1 END) AS non_owner_verified FROM members").bind(user.id,user.id).first();
 if(!row||![row.total,row.non_owner_enabled,row.non_owner_verified].every(n=>Number.isSafeInteger(n)&&n>=0)||row.non_owner_verified>row.non_owner_enabled||row.non_owner_enabled>row.total)throw new Error('Invalid count');
 return reply({ok:true,source:'members',asOf:new Date().toISOString(),counts:row});
 }catch{return reply({ok:false,error:'finance_unavailable'},503);}
}
export const onRequest=()=>reply({ok:false,error:'method_not_allowed'},405,{allow:'GET'});
