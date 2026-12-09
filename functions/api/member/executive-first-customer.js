import {reply,ready,member} from './_auth.js';
import {countFirstCustomerCandidates} from '../../_lib/first-customer-evidence.mjs';
export async function onRequestGet({request,env}){
 try{
 if(!ready(env)||!env.FINANCE_OWNER_MEMBER_ID)return reply({ok:false,error:'finance_unavailable'},503);
 const user=await member(request,env);if(!user)return reply({ok:false,error:'authentication_required'},401);
 if(user.id!==env.FINANCE_OWNER_MEMBER_ID)return reply({ok:false,error:'forbidden'},403);
 const asOf=new Date().toISOString();
 const count=await countFirstCustomerCandidates(env.DB,user.id,asOf);
 return reply({ok:true,source:'verified_payment_membership_candidates',brand:'KIN',asOf,count,manual_customer_classification_required:true});
 }catch{return reply({ok:false,error:'finance_unavailable'},503);}
}
export const onRequest=()=>reply({ok:false,error:'method_not_allowed'},405,{allow:'GET'});
