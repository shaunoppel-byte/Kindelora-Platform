import {reply,ready,member} from './_auth.js';
import {readContractedMrr} from '../../_lib/finance-contracted-mrr.js';
export async function onRequestGet({request,env}){
 try{
 if(!ready(env)||typeof env.FINANCE_OWNER_MEMBER_ID!=='string'||!env.FINANCE_OWNER_MEMBER_ID.trim())return reply({ok:false,error:'finance_unavailable'},503);
 const user=await member(request,env);
 if(!user)return reply({ok:false,error:'authentication_required'},401);
 if(user.id!==env.FINANCE_OWNER_MEMBER_ID)return reply({ok:false,error:'forbidden'},403);
 const asOf=new Date().toISOString();
 const data=await readContractedMrr(env.DB,asOf);
 return reply({ok:true,brand:'KIN',source:'contracted_ledger',asOf,...data});
 }catch{return reply({ok:false,error:'finance_unavailable'},503);}
}
export const onRequest=()=>reply({ok:false,error:'method_not_allowed'},405,{allow:'GET'});
