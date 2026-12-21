import {previewTrialMember} from '../../_lib/reflect-access.mjs';
import {reply,ready,member,originOK} from './_auth.js';
import {getComplimentaryTrial,startComplimentaryTrial,endComplimentaryTrial,TERMS_VERSION} from '../../_lib/plus-complimentary-trial.mjs';
const origin='https://kindelora.pages.dev';
const respond=(body,status=200)=>reply(body,status,{'cache-control':'private, no-store','vary':'Cookie'});
const fail=(status,reason)=>respond({state:'unavailable',reason},status);
const validRequest=request=>request&&new URL(request.url).origin===origin;
export async function onRequestGet({request,env}={}){
 try{
  if(!request||!ready(env)||env.KINDELORA_COMPLIMENTARY_TRIAL_ENABLED!=='true'||env.KINDELORA_COMPLIMENTARY_TRIAL_DB_VERIFIED!=='true')return respond({state:'unavailable'});
  const primary=validRequest(request);
  const user=primary?await member(request,env):await previewTrialMember(request,env);
  if(!primary&&!user)return respond({state:'unavailable'});
  const result=await getComplimentaryTrial({env,user});
  // Only an authenticated caller receives their existing member ID, used for stale
  // account confirmation on POST. No public counts, email or stored identifiers.
  return respond({...result,...(user?{memberId:user.id}:{}),termsVersion:TERMS_VERSION});
 }catch{return respond({state:'unavailable'});}
}
async function smallJSON(request){
 const n=Number(request.headers.get('content-length')||0);
 if(!Number.isSafeInteger(n)||n<0||n>1024)return null;
 const reader=request.body?.getReader();if(!reader)return null;
 const chunks=[];let total=0;
 while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>1024){await reader.cancel();return null}chunks.push(value)}
 const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength}
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{return null}
}
export async function onRequestPost({request,env}={}){
 try{
  if(!request||!originOK(request))return fail(403,'invalid_origin');
  const primary=validRequest(request);
  if(!primary&&env?.REFLECT_PREVIEW_TRIAL_MODE!=='synthetic-only')return fail(403,'invalid_origin');
  if(!ready(env))return fail(503,'unavailable');
  if(!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get('content-type')||''))return fail(415,'json_required');
  const user=primary?await member(request,env):await previewTrialMember(request,env);
  if(!user)return primary?fail(401,'sign_in'):fail(403,'invalid_origin');
  const b=await smallJSON(request);
  const keys=['action','expectedMemberId','termsVersion','confirmed'];
  if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==keys.length||Object.keys(b).some(k=>!keys.includes(k))||!['start','end'].includes(b.action)||b.termsVersion!==TERMS_VERSION||b.confirmed!==true)return fail(400,'confirmation_required');
  if(b.expectedMemberId!==user.id)return fail(409,'account_changed');
  // Revalidate after the bounded body read in case the permit or session changed.
  if(!primary&&(await previewTrialMember(request,env))?.id!==user.id)return fail(403,'invalid_origin');
  const r=await (b.action==='start'?startComplimentaryTrial:endComplimentaryTrial)({env,user});
  const success=b.action==='start'?r.state==='active':r.state==='ended'||r.state==='expired';
  return respond({...r,memberId:user.id,termsVersion:TERMS_VERSION},success?200:409);
 }catch{return fail(503,'unavailable');}
}
