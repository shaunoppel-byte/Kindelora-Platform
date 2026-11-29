import {reply,ready,member} from './_auth.js';
export async function onRequestGet({request,env}){
 try{
  if(!ready(env)||typeof env.FINANCE_OWNER_MEMBER_ID!=='string'||!env.FINANCE_OWNER_MEMBER_ID.trim())return reply({ok:false,error:'finance_unavailable'},503);
  const user=await member(request,env);
  if(!user)return reply({ok:false,error:'authentication_required'},401);
  if(user.id!==env.FINANCE_OWNER_MEMBER_ID)return reply({ok:false,error:'forbidden'},403);
  const asOf=new Date().toISOString();
  const from=asOf.slice(0,7)+'-01T00:00:00.000Z';
  const row=await env.DB.prepare("SELECT COUNT(*) AS verified_count FROM members WHERE email_verified_at IS NOT NULL AND disabled_at IS NULL AND email_verified_at>=? AND email_verified_at<=?").bind(from,asOf).first();
  if(!Number.isSafeInteger(row?.verified_count)||row.verified_count<0)return reply({ok:false,error:'finance_unavailable'},503);
  return reply({ok:true,source:'verified_member_registrations',brand:'KIN',period:'month_to_date_utc',from,asOf,verifiedCount:row.verified_count});
 }catch{return reply({ok:false,error:'finance_unavailable'},503);}
}
export const onRequest=()=>reply({ok:false,error:'method_not_allowed'},405,{allow:'GET'});
