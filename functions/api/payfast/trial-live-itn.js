// Separate callback for future live trials; OFF unless explicitly provisioned.
// Existing immediate subscription and renewal ITN routes are untouched.
import {captureLiveTrialEvidence,liveTrialEvidenceReady} from '../../_lib/plus-trial-live-evidence.mjs';
import {reconcileLiveTrial,liveTrialReconciliationReady} from '../../_lib/plus-trial-live-reconciliation.mjs';
import {parseTrialSandboxNotification} from '../../_lib/plus-trial-payfast-sandbox-intake.mjs';
const reply=(status,reason)=>new Response(JSON.stringify({accepted:status===200,reason,grantEntitlement:false}),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function onRequestPost({request,env}={}){
 if(!request||!liveTrialEvidenceReady(env))return reply(503,'live_trial_intake_disabled');
 if(new URL(request.url).origin!=='https://kindelora.pages.dev')return reply(403,'invalid_host');
 if(!/^application\/x-www-form-urlencoded(?:\s*;|\s*$)/i.test(request.headers.get('content-type')||''))return reply(415,'unsupported_content_type');
 const n=Number(request.headers.get('content-length')||0);if(!Number.isSafeInteger(n)||n<0||n>16384)return reply(413,'body_too_large');
 try{
  const reader=request.body?.getReader();if(!reader)return reply(400,'invalid_body');
  const chunks=[];let total=0;
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>16384){await reader.cancel();return reply(413,'body_too_large');}chunks.push(value);}
  const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
  const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  const r=await captureLiveTrialEvidence({env,request,raw});
  if(!r.ok)return reply(r.status,'live_trial_notification_not_accepted');
  // Evidence has committed. Reconciliation may be retried on exact duplicate
  // callbacks. Do not lose the acknowledged receipt or run any charge API.
  if(liveTrialReconciliationReady(env)){
   const e=parseTrialSandboxNotification(raw);
   const reconciliation=await reconcileLiveTrial({env,reference:e.reference});
   if(!reconciliation.complete&&reconciliation.state!=='positive_payment_review_required')
    return reply(503,'live_trial_evidence_recorded_reconciliation_pending');
  }
  return reply(200,'live_trial_evidence_recorded');
 }catch{return reply(400,'invalid_body');}
}
export const onRequestGet=()=>reply(405,'method_not_allowed');
