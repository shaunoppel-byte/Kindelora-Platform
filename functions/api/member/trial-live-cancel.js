// Separate authenticated trial cancellation route. No new checkout or charges.
import {reply,ready,member,originOK} from './_auth.js';
import {cancelLiveTrial,cancellationReady} from '../../_lib/plus-trial-live-cancellation.mjs';
export async function onRequestPost({request,env}={}){
 const fail=(status,reason)=>reply({ok:false,reason,confirmed:false},status);
 if(!request||!ready(env)||!cancellationReady(env))return fail(503,'cancellation_unavailable');
 if(new URL(request.url).origin!=='https://kindelora.pages.dev'||!originOK(request))return fail(403,'invalid_origin');
 if(!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get('content-type')||''))return fail(415,'json_required');
 const length=Number(request.headers.get('content-length')||0);if(!Number.isSafeInteger(length)||length<0||length>1024)return fail(413,'body_too_large');
 try{
  const user=await member(request,env);if(!user)return fail(401,'authentication_required');
  const reader=request.body?.getReader();if(!reader)return fail(400,'invalid_request');
  const chunks=[];let total=0;
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>1024){await reader.cancel();return fail(413,'body_too_large');}chunks.push(value);}
  const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==2||data.explicit!==true||!/^kin_live_trial_[A-Za-z0-9_-]{1,112}$/.test(data.reference||''))return fail(400,'invalid_request');
  const r=await cancelLiveTrial({env,verifiedMemberId:user.id,reference:data.reference});
  return reply(r,r.ok?200:r.reason==='trial_not_found'?404:r.reason==='paid_membership_management_required'?409:503);
 }catch{return fail(503,'cancellation_unavailable');}
}
export const onRequestGet=()=>reply({ok:false,reason:'method_not_allowed'},405,{allow:'POST'});
