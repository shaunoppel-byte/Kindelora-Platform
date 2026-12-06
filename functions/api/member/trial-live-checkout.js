// Separate live trial endpoint. Immediate paid checkout is unchanged.
import {reply,ready,member,originOK} from './_auth.js';
import {liveTrialCheckoutReady,executeLiveTrialCheckout,canOfferLiveTrial} from '../../_lib/plus-trial-live-checkout.mjs';
const origin='https://kindelora.pages.dev';
const fail=(status,reason)=>reply({ok:false,reason,environment:'live',grantEntitlement:false},status);
export async function onRequestGet({request,env}={}){
 try{
  if(!request||!ready(env)||new URL(request.url).origin!==origin||!liveTrialCheckoutReady(env))return reply({ok:true,trialAvailable:false,immediateOptionUnchanged:true});
  const u=await member(request,env);
  return reply({ok:true,trialAvailable:await canOfferLiveTrial({env,user:u}),immediateOptionUnchanged:true});
 }catch{return reply({ok:true,trialAvailable:false,immediateOptionUnchanged:true});}
}
export async function onRequestPost({request,env}={}){
 try{
  if(!request||!ready(env)||!liveTrialCheckoutReady(env))return fail(503,'trial_checkout_unavailable');
  if(new URL(request.url).origin!==origin||!originOK(request))return fail(403,'invalid_origin');
  if(!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get('content-type')||''))return fail(415,'json_required');
  const u=await member(request,env);if(!u)return fail(401,'authentication_required');
  const len=Number(request.headers.get('content-length')||0);if(!Number.isSafeInteger(len)||len<0||len>2048)return fail(413,'body_too_large');
  const reader=request.body?.getReader();if(!reader)return fail(400,'invalid_request');
  const chunks=[];let total=0;while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>2048){await reader.cancel();return fail(413,'body_too_large');}chunks.push(value);}
  const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
  let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{return fail(400,'invalid_request');}
  const keys={quote:['action','plan'],notice:['action','quoteRef','explicit','termsVersion'],'verify-notice':['action','quoteRef','explicit','termsVersion'],'confirm-receipt':['action','quoteRef','explicit','termsVersion','proof'],start:['action','quoteRef','explicit','termsVersion'],resume:['action','reference']};
  if(!body||typeof body!=='object'||Array.isArray(body)||!Object.hasOwn(keys,body.action)||Object.keys(body).length!==keys[body.action].length||Object.keys(body).some(k=>!keys[body.action].includes(k)))return fail(400,'invalid_request');
  const result=await executeLiveTrialCheckout({env,user:u,...body});
  const {status,...safe}=result;return reply(safe,typeof status==='number'?status:200);
 }catch{return fail(503,'trial_checkout_unavailable');}
}
