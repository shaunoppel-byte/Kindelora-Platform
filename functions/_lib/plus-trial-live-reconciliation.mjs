// Trusted server-only reconciliation of persisted, authenticated trial evidence.
// No caller-supplied mandate, amount, provider status or payment timestamp.
// No charge operation. Positive receipts remain pending settlement integration.
import {activateVerifiedLiveTrial} from './plus-trial-live-activation.mjs';
import {cancelLiveTrial,cancellationReady} from './plus-trial-live-cancellation.mjs';
import {verifyFirstTrialPayment} from './plus-trial-live-first-receipt.mjs';
import {commitVerifiedFirstTrialConversion} from './plus-trial-live-conversion.mjs';
import {liveTrialEvidenceReady} from './plus-trial-live-evidence.mjs';
const DAY7=604800000;
const refOK=s=>typeof s==='string'&&/^kin_live_trial_[A-Za-z0-9_-]{1,112}$/.test(s);
const int=n=>Number.isSafeInteger(n)&&n>=0;
const result=(state,complete=false)=>({state,complete,grantEntitlement:false});
export function liveTrialReconciliationReady(env){
 return env?.PAYFAST_TRIAL_LIVE_RECONCILIATION_ENABLED==='true'&&liveTrialEvidenceReady(env)&&cancellationReady(env)&&env.PAYFAST_TRIAL_LIVE_SCHEDULE_VERIFICATION_ENABLED==='true';
}
export async function reconcileLiveTrial({env,reference,clock=()=>Date.now(),fetchImpl=fetch}={}){
 if(!liveTrialReconciliationReady(env)||!refOK(reference))return result('reconciliation_disabled');
 const db=env.DB;
 try{
  const read=()=>db.prepare("SELECT t.reference,t.member_id,t.status,t.earliest_charge_ms,t.cancel_requested_ms,m.disabled_at,m.email_verified_at,EXISTS(SELECT 1 FROM plus_trial_verified_conversions c WHERE c.trial_reference=t.reference) AS converted,EXISTS(SELECT 1 FROM plus_trial_live_provider_evidence e WHERE e.trial_reference=t.reference AND e.amount_minor>0) AS positive_observed,EXISTS(SELECT 1 FROM plus_trial_live_provider_evidence e WHERE e.trial_reference=t.reference AND e.classification<>'zero_setup_observed') AS invalid_observed,(SELECT COUNT(DISTINCT e.mandate_digest) FROM plus_trial_live_provider_evidence e WHERE e.trial_reference=t.reference) AS mandates FROM plus_trial_reservations t JOIN members m ON m.id=t.member_id WHERE t.reference=? AND t.brand='KIN'").bind(reference).first();
  let r=await read(),now=clock();
  if(!r||!int(now)||!int(r.earliest_charge_ms)||!r.member_id)return result('trial_unavailable');
  if(r.converted===1)return result('paid_membership_management',true);
  // A positive receipt is not a verified settlement date or conversion.
  // Never create another paid order or cancel an otherwise valid paid mandate
  // automatically here. Explicit prior cancellation still takes precedence.
  if(r.cancel_requested_ms!==null||['cancel_pending','cancelled'].includes(r.status)){
   const c=await cancelLiveTrial({env,verifiedMemberId:r.member_id,reference,clock,fetchImpl});
   return result(c.confirmed?'known_mandates_cancelled':'cancellation_pending',c.confirmed===true);
  }
  if(r.positive_observed===1){
   if(env.PAYFAST_TRIAL_LIVE_PAYMENT_HISTORY_ENABLED!=='true'||env.PAYFAST_TRIAL_LIVE_CONVERSION_ENABLED!=='true')return result('positive_payment_review_required');
   const receipt=await verifyFirstTrialPayment({env,reference,clock,fetchImpl});
   if(!receipt.verified)return result('first_payment_verification_pending');
   const conversion=await commitVerifiedFirstTrialConversion({env,reference,clock});
   return result(conversion.committed?'first_payment_converted':'first_payment_conversion_pending',conversion.committed===true);
  }
  if(r.disabled_at!==null||r.email_verified_at===null)return result('account_review_required');
  if(!int(r.mandates)||r.mandates===0)return result('awaiting_provider_evidence');
  // A late setup or competing mandate may not safely activate. Preserve an
  // explicit persistent cancellation intent and reconcile the observed token.
  // For an already activated trial, deadline alone is not a reason to cancel.
  if(r.invalid_observed===1||r.mandates!==1||(r.status==='reserved'&&now+DAY7>r.earliest_charge_ms)||r.status==='expired'){
   const c=await cancelLiveTrial({env,verifiedMemberId:r.member_id,reference,clock,fetchImpl});
   return result(c.confirmed?'known_mandates_cancelled':'cancellation_pending',c.confirmed===true);
  }
  if(r.status==='trialing')return result('trial_activated',true);
  if(r.status!=='reserved')return result('trial_unavailable');
  const a=await activateVerifiedLiveTrial({env,verifiedMemberId:r.member_id,reference,clock,fetchImpl});
  if(a.activated)return result('trial_activated',true);
  // Re-read after the network round trip to detect cancellation or late
  // conflicting evidence. Do not retry activation after a cancellation wins.
  r=await read();now=clock();
  if(r?.converted===1)return result('paid_membership_management',true);
  if(r&&r.positive_observed!==1&&(r.cancel_requested_ms!==null||['cancel_pending','cancelled','expired'].includes(r.status)||r.invalid_observed===1||r.mandates>1||(r.status==='reserved'&&int(now)&&now+DAY7>r.earliest_charge_ms))){
   const c=await cancelLiveTrial({env,verifiedMemberId:r.member_id,reference,clock,fetchImpl});
   return result(c.confirmed?'known_mandates_cancelled':'cancellation_pending',c.confirmed===true);
  }
  return result('schedule_verification_pending');
 }catch{return result('reconciliation_unavailable');}
}
