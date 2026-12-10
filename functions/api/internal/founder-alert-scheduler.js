// GP-24: only the signed, dedicated GitHub main scheduler can invoke this route.
// No caller-supplied recipient, subscriber, dates, payment or email payload.
import {verifyFounderAlertScheduler} from '../../_lib/founder-alert-scheduler-auth.mjs';
import {testFounderAlertEmail} from '../../_lib/founder-alert-email-test.mjs';
import {runFounderAlertCycle} from '../../_lib/founder-alert-runner.mjs';
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-kin-alert-revision':'gp24-scheduler-v1'}});
export function createAlertSchedulerHandler({verify=verifyFounderAlertScheduler,run=runFounderAlertCycle,testEmail=testFounderAlertEmail}={}){
 return async function({request,env}={}){
  try{
   if(!request||new URL(request.url).origin!=='https://kindelora.pages.dev')return reply(403,{ok:false});
   const auth=request.headers.get('authorization');
   if(!auth||!await verify(auth))return reply(403,{ok:false});
   if(!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get('content-type')||''))return reply(415,{ok:false});
   const reader=request.body?.getReader();if(!reader)return reply(400,{ok:false});
   let n=0;const chunks=[];
   while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>128){await reader.cancel();return reply(413,{ok:false});}chunks.push(value);}
   const raw=new Uint8Array(n);let p=0;for(const c of chunks){raw.set(c,p);p+=c.byteLength;}
   const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
   if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==1||!['probe','cycle','test_email'].includes(data.action))return reply(400,{ok:false});
   const enabled=env?.FOUNDER_ALERT_SCHEDULER_RELEASE_APPROVED==='true'&&env.FOUNDER_ALERT_RUNNER_ENABLED==='true'&&env.FOUNDER_ALERTS_ENABLED==='true';
   if(data.action==='probe')return reply(200,{ok:true,authenticated:true,enabled});
   if(data.action==='test_email'){
    if(!await verify(auth,{requiredEvent:'workflow_dispatch'}))return reply(403,{ok:false});
    const result=await testEmail({env});
    return result?.state==='provider_accepted'?reply(200,{ok:true,testAccepted:true}):reply(503,{ok:false,reason:'test_unconfirmed'});
   }
   if(!enabled)return reply(503,{ok:false,reason:'scheduler_disabled'});
   const result=await run({env});
   if(result?.ok!==true)return reply(503,{ok:false,reason:'cycle_review_required'});
   // Deliberately omit customer, provider, delivery payload and event IDs.
   return reply(200,{ok:true,cycleCompleted:true,backlog:result.backlog===true||result.scans.some(s=>s.state==='backlog')});
  }catch{return reply(503,{ok:false,reason:'scheduler_unavailable'});}
 };
}
export const onRequestPost=createAlertSchedulerHandler();
export const onRequestGet=()=>reply(405,{ok:false});
