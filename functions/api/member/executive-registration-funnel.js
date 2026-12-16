import {reply,ready,member} from './_auth.js';
import {registrationFunnel} from '../../_lib/registration-funnel.mjs';
const unavailable=()=>reply({ok:false,error:'registration_funnel_unavailable'},503);
export async function onRequestGet({request,env}){
 try{
 if(!ready(env)||typeof env.FINANCE_OWNER_MEMBER_ID!=='string'||!env.FINANCE_OWNER_MEMBER_ID.trim())return unavailable();
 const user=await member(request,env);if(!user)return reply({ok:false,error:'authentication_required'},401);
 if(user.id!==env.FINANCE_OWNER_MEMBER_ID)return reply({ok:false,error:'forbidden'},403);
 const url=new URL(request.url);
 if(url.origin!=='https://kindelora.pages.dev'||url.search||url.hash)return reply({ok:false,error:'invalid_scope'},400);
 if(env.FINANCE_KIN_REGISTRATION_COHORT_VERIFIED!=='true')return unavailable();
 return reply({ok:true,brand:'KIN',source:'verified_registration_receipt_cohort',manual_customer_classification_required:true,...await registrationFunnel(env.DB,user.id,new Date().toISOString())});
 }catch{return unavailable();}
}
export const onRequest=()=>reply({ok:false,error:'method_not_allowed'},405,{allow:'GET'});
