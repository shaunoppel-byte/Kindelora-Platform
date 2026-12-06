import {reply,ready,member,random} from '../member/_auth.js';
import {previewTrialQuote} from '../../_lib/plus-trial-quote-preview.mjs';
// Private, explicitly enabled owner preview. No payment or trial enrollment.
export async function onRequestGet({request,env}={}){
 const hidden=()=>reply({ok:false,reason:'trial_preview_unavailable'},404);
 try{
  if(!request||!ready(env)||env.KINDELORA_TRIAL_QUOTE_PREVIEW_ENABLED!=='true'||typeof env.FINANCE_OWNER_MEMBER_ID!=='string'||!env.FINANCE_OWNER_MEMBER_ID)return hidden();
  const url=new URL(request.url);
  if(url.origin!=='https://kindelora.pages.dev')return hidden();
  const user=await member(request,env);
  if(!user||user.id!==env.FINANCE_OWNER_MEMBER_ID)return hidden();
  const entries=[...url.searchParams.entries()];
  if(entries.length===1&&entries[0][0]==='capability'&&entries[0][1]==='1')return reply({ok:true,previewOnly:true,trialCheckoutReady:false});
  if(entries.length!==1||entries[0][0]!=='plan'||!['monthly','annual'].includes(entries[0][1]))return reply({ok:false,reason:'invalid_request'},400);
  const result=await previewTrialQuote({plan:entries[0][1],memberId:user.id,reference:'trialfx_'+random(),nowMs:Date.now(),fxEndpoint:env.PAYFAST_LIVE_FX_ENDPOINT??'https://api.frankfurter.dev/v1/latest?base=USD&symbols=ZAR'});
  return result.ok?reply(result):reply({ok:false,reason:'quote_unavailable'},503);
 }catch{return reply({ok:false,reason:'trial_preview_unavailable'},503);}
}
export const onRequest=()=>reply({ok:false,reason:'method_not_allowed'},405,{allow:'GET'});
