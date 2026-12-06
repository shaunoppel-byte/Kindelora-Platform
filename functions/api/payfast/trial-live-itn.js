// Separate callback for future live trials; OFF unless explicitly provisioned.
// Existing immediate subscription and renewal ITN routes are untouched.
import {captureLiveTrialEvidence,liveTrialEvidenceReady} from '../../_lib/plus-trial-live-evidence.mjs';
import {reconcileLiveTrial,liveTrialReconciliationReady} from '../../_lib/plus-trial-live-reconciliation.mjs';
import {parseTrialSandboxNotification} from '../../_lib/plus-trial-payfast-sandbox-intake.mjs';
import {processAuthenticatedLivePayFastRenewal} from '../../_lib/payfast-live-renewal-transaction-pipeline.js';
import {verifyLivePlusD1Schema} from '../../_lib/payfast-live-d1-schema-preflight.js';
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
  const e=parseTrialSandboxNotification(raw);
  if(!e||!e.reference.startsWith('kin_live_trial_'))return reply(400,'invalid_notification');
  // Trial-origin recurring callbacks keep their original notify_url.
  // Routing alone never authenticates the event: the existing paid renewal
  // pipeline performs independent source/signature/provider validation.
  const converted=await env.DB.prepare("SELECT c.provider_payment_reference,c.amount_minor FROM plus_trial_verified_conversions c JOIN plus_orders o ON o.id=c.trial_reference AND o.status='paid' AND o.payment_reference=c.provider_payment_reference JOIN plus_payfast_recurring_links l ON l.initial_order_id=o.id WHERE c.trial_reference=?").bind(e.reference).first();
  if(converted&&e.amountMinor>0&&e.providerPaymentId!==converted.provider_payment_reference){
   if(env.PAYFAST_TRIAL_LIVE_RENEWAL_ROUTING_VERIFIED!=='true'||env.PAYFAST_LIVE_RENEWAL_ITN_ENABLED!=='true')return reply(503,'trial_renewal_unavailable');
   if(!(await verifyLivePlusD1Schema({db:env.DB,requireRecurring:true})).ready)return reply(503,'trial_renewal_schema_unavailable');
   const r=await processAuthenticatedLivePayFastRenewal({db:env.DB,request,raw,merchantId:env.PAYFAST_LIVE_MERCHANT_ID,passphrase:env.PAYFAST_LIVE_PASSPHRASE,allowedCidrs:env.PAYFAST_LIVE_ALLOWED_CIDRS});
   return r.committed===true?reply(200,r.duplicate?'verified_renewal_duplicate_acknowledged':'verified_renewal_recorded'):reply(503,'trial_renewal_not_committed');
  }
  // Exact original positive-payment replay and zero-fee setup replay still
  // require authenticated evidence readback, never a new renewal.
  const r=await captureLiveTrialEvidence({env,request,raw});
  if(!r.ok)return reply(r.status,'live_trial_notification_not_accepted');
  // Evidence has committed. Reconciliation may be retried on exact duplicate
  // callbacks. Do not lose the acknowledged receipt or run any charge API.
  if(liveTrialReconciliationReady(env)){
   const reconciliation=await reconcileLiveTrial({env,reference:e.reference});
   if(!reconciliation.complete&&reconciliation.state!=='positive_payment_review_required')
    return reply(503,'live_trial_evidence_recorded_reconciliation_pending');
  }
  return reply(200,'live_trial_evidence_recorded');
 }catch{return reply(503,'trial_notification_unavailable');}
}
export const onRequestGet=()=>reply(405,'method_not_allowed');
