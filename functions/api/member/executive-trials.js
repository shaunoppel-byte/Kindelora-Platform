import {reply,ready,member} from './_auth.js';
import {summarizeTrials} from '../../_lib/finance-trial-cohort.mjs';
// Owner-only; no customer IDs, tokens, payment data or writes in response.
// Each company requires its own verified source adapter. No cross-brand fallback.
const unavailable=()=>reply({ok:false,error:'trial_source_unavailable'},503);
export async function onRequestGet({request,env}){
 try{
 if(!ready(env)||typeof env.FINANCE_OWNER_MEMBER_ID!=='string'||!env.FINANCE_OWNER_MEMBER_ID.trim())return unavailable();
 const user=await member(request,env);
 if(!user)return reply({ok:false,error:'authentication_required'},401);
 if(user.id!==env.FINANCE_OWNER_MEMBER_ID)return reply({ok:false,error:'forbidden'},403);
 const url=new URL(request.url),brand=url.searchParams.get('brand');
 if(!['KIN','VEL','KDR','SMV'].includes(brand))return reply({ok:false,error:'invalid_brand'},400);
 if(brand!=='KIN'||env.FINANCE_KIN_TRIAL_SOURCE_VERIFIED!=='true')return unavailable();
 const now=Date.now();
 // Future verified ITN handler must atomically record the first successful
 // positive receipt linked to the exact trial mandate, never a zero setup.
 const result=await env.DB.prepare(`SELECT t.reference,t.plan,t.accepted_ms,t.recurring_minor AS amount_minor,t.earliest_charge_ms AS bill_ms,t.status,t.trial_start_ms AS start_ms,t.trial_end_ms AS end_ms,t.cancel_requested_ms AS cancel_ms,c.first_paid_ms,c.amount_minor AS first_paid_minor,c.verified
 FROM plus_trial_reservations t JOIN members m ON m.id=t.member_id
 LEFT JOIN plus_trial_verified_conversions c ON c.trial_reference=t.reference
 WHERE t.brand='KIN' AND t.member_id<>? AND t.member_id NOT GLOB 'wellbeing-prod-qa-*' AND t.member_id NOT GLOB 'trial-qa-*'
 ORDER BY t.accepted_ms,t.reference LIMIT 10001`).bind(user.id).all();
 if(result.success!==true||!Array.isArray(result.results)||result.results.length>10000)return unavailable();
 const data=summarizeTrials(result.results,now);
 return reply({ok:true,brand,source:'verified_trial_ledger',currency:'ZAR',asOf:new Date(now).toISOString(),observation_days:7,...data});
 }catch{return unavailable();}
}
export const onRequest=()=>reply({ok:false,error:'method_not_allowed'},405,{allow:'GET'});
