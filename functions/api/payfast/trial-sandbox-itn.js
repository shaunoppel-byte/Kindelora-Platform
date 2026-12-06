// Separate PayFast sandbox-only notification destination; never use for live payments.
import {captureTrialSandboxItn} from '../../_lib/plus-trial-payfast-sandbox-intake.mjs';
const reply=(status,reason)=>new Response(JSON.stringify({accepted:status===200,reason,grantEntitlement:false}),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function onRequestPost({request,env}={}){
 if(!request||env?.PAYFAST_TRIAL_SANDBOX_ITN_ENABLED!=='true')return reply(503,'sandbox_disabled');
 const length=Number(request.headers.get('content-length')||0);
 if(!Number.isSafeInteger(length)||length<0||length>16384)return reply(413,'body_too_large');
 try{
  // Stream bounded bytes rather than reading arbitrary unauthenticated bodies.
  const reader=request.body?.getReader();if(!reader)return reply(400,'invalid_body');
  const chunks=[];let total=0;
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>16384){await reader.cancel();return reply(413,'body_too_large');}chunks.push(value);}
  const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
  const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  const r=await captureTrialSandboxItn({db:env.PAYFAST_SANDBOX_DB,productionDb:env.DB,env,request,raw});
  return reply(r.status,r.reason);
 }catch{return reply(400,'invalid_body');}
}
export async function onRequestGet(){return reply(405,'method_not_allowed');}
