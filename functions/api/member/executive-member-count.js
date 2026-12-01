import {reply,ready,member} from './_auth.js';
export async function onRequestGet({request,env}){
 try{
 if(!ready(env)||typeof env.FINANCE_OWNER_MEMBER_ID!=='string'||!env.FINANCE_OWNER_MEMBER_ID.trim())return reply({ok:false,error:'finance_unavailable'},503);
 const user=await member(request,env);
 if(!user)return reply({ok:false,error:'authentication_required'},401);
 if(user.id!==env.FINANCE_OWNER_MEMBER_ID)return reply({ok:false,error:'forbidden'},403);
 const result=await env.DB.prepare('SELECT id, disabled_at IS NULL AS enabled, email_verified_at IS NOT NULL AS verified FROM members ORDER BY id LIMIT 10001').all();
 if(result.success!==true||!Array.isArray(result.results)||result.results.length>10000)throw new Error('Unavailable');
 const accounts=result.results.map((r,i)=>{if(typeof r.id!=='string'||![0,1].includes(r.enabled)||![0,1].includes(r.verified))throw new Error('Invalid account');return {record:i+1,owner:r.id===user.id,enabled:r.enabled===1,verified:r.verified===1};});
 const row={total:accounts.length,non_owner_enabled:accounts.filter(r=>!r.owner&&r.enabled).length,non_owner_verified:accounts.filter(r=>!r.owner&&r.enabled&&r.verified).length};
 if(!row||![row.total,row.non_owner_enabled,row.non_owner_verified].every(n=>Number.isSafeInteger(n)&&n>=0)||row.non_owner_verified>row.non_owner_enabled||row.non_owner_enabled>row.total)throw new Error('Invalid count');
 return reply({ok:true,source:'members',asOf:new Date().toISOString(),counts:row,accounts});
 }catch{return reply({ok:false,error:'finance_unavailable'},503);}
}
export const onRequest=()=>reply({ok:false,error:'method_not_allowed'},405,{allow:'GET'});
