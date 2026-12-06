import {reply,ready,member} from './_auth.js';
import {sandboxHostedReady,executeHostedSandboxTrial} from '../../_lib/plus-trial-hosted-sandbox.mjs';
const origin='https://kindelora.pages.dev';
async function owner(request,env){
 if(!request||!ready(env)||new URL(request.url).origin!==origin||!sandboxHostedReady(env)||!env.FINANCE_OWNER_MEMBER_ID)return null;
 const u=await member(request,env);return u?.id===env.FINANCE_OWNER_MEMBER_ID?u:null;
}
export async function onRequestGet({request,env}={}){
 try{if(!await owner(request,env))return reply({ok:false,reason:'sandbox_unavailable'},404);return reply({ok:true,environment:'sandbox',hostedQaAvailable:true,customerTrialLive:false});}
 catch{return reply({ok:false,reason:'sandbox_unavailable'},503);}
}
export async function onRequestPost({request,env}={}){
 try{
  if(!request||request.headers.get('Origin')!==origin||!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')||''))return reply({ok:false,reason:'invalid_request'},403);
  const u=await owner(request,env);
  if(!u)return reply({ok:false,reason:'sandbox_unavailable'},404);
  const declared=Number(request.headers.get('content-length')||0);if(!Number.isSafeInteger(declared)||declared<0||declared>2048)return reply({ok:false,reason:'invalid_request'},413);
  const reader=request.body?.getReader();if(!reader)return reply({ok:false,reason:'invalid_request'},400);
  const chunks=[];let size=0;while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();return reply({ok:false,reason:'invalid_request'},413);}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
  let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{return reply({ok:false,reason:'invalid_request'},400);}
  if(!body||typeof body!=='object'||Array.isArray(body))return reply({ok:false,reason:'invalid_request'},400);
  const allowed={quote:['action','plan'],notice:['action','quoteRef','explicit','termsVersion'],'verify-notice':['action','quoteRef','explicit','termsVersion'],'confirm-receipt':['action','quoteRef','explicit','termsVersion','proof'],start:['action','quoteRef','explicit','termsVersion'],resume:['action','reference'],status:['action','reference'],cancel:['action','reference']};
  if(!Object.hasOwn(allowed,body.action)||Object.keys(body).length!==allowed[body.action].length||Object.keys(body).some(k=>!allowed[body.action].includes(k)))return reply({ok:false,reason:'invalid_request'},400);
  const result=await executeHostedSandboxTrial({env,ownerId:u.id,ownerEmail:u.email_normalized,...body});
  const {status,...safe}=result;return reply(safe,status??200);
 }catch{return reply({ok:false,reason:'sandbox_unavailable'},503);}
}
