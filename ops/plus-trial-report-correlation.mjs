// Offline correlation of untrusted fixture/input evidence. This module cannot
// authenticate a PayFast response, write a receipt or enable any entitlement.
import {assessTrialReportCandidate} from '../functions/_lib/plus-trial-report-candidate.mjs';
const DAY=86400000;
const deny=(reason,extra={})=>({...extra,reason,providerAuthenticated:false,coverageVerified:false,timezoneVerified:false,verified:false,grantEntitlement:false});
const int=n=>Number.isSafeInteger(n)&&n>=0;
export function correlateTrialReportCandidate({trial,activation,evidence,query,reports,expectedMerchantId}={}){
 try{
  if(typeof expectedMerchantId!=='string'||!/^\d{8}$/.test(expectedMerchantId)||!trial||!activation||!evidence||trial.brand!=='KIN'||trial.status!=='trialing'||trial.cancel_requested_ms!==null||trial.converted!==false)return deny('trial_ineligible');
  const reference=trial.reference, paymentRef=evidence.provider_payment_ref;
  if(typeof reference!=='string'||!/^kin_live_trial_[A-Za-z0-9_-]{1,112}$/.test(reference)||typeof paymentRef!=='string'||!/^\d{1,18}$/.test(paymentRef)||activation.trial_reference!==reference||evidence.trial_reference!==reference||evidence.merchant_id!==expectedMerchantId||evidence.classification!=='positive_receipt_observed'||typeof activation.mandate_digest!=='string'||!/^[a-f0-9]{64}$/.test(activation.mandate_digest)||evidence.mandate_digest!==activation.mandate_digest||!int(trial.recurring_minor)||trial.recurring_minor<500||evidence.amount_minor!==trial.recurring_minor)return deny('evidence_mismatch');
  const setupMs=activation.setup_ms, earliestChargeMs=trial.earliest_charge_ms, scheduledMs=activation.next_charge_ms, observedMs=evidence.observed_ms;
  if(![setupMs,earliestChargeMs,scheduledMs,observedMs].every(int)||earliestChargeMs-setupMs<7*DAY||scheduledMs<earliestChargeMs||observedMs<scheduledMs||observedMs-scheduledMs>3*DAY)return deny('invalid_window');
  const v=query?.data?.response;
  if(query?.code!==200||query.status!=='success'||!v||!['string','number'].includes(typeof v.pf_payment_id)||String(v.pf_payment_id)!==paymentRef||v.m_payment_id!==reference||v.status!=='COMPLETE'||v.amount!==trial.recurring_minor||v.cc_status!=='00')return deny('query_mismatch');
  const r=assessTrialReportCandidate({reports,reference,paymentRef,amountMinor:trial.recurring_minor,setupMs,earliestChargeMs,scheduledMs,observedMs});
  if(!r.candidate)return deny(r.reason,{candidate:false});
  return deny('correlated_candidate_only',{candidate:true,queryShapeMatched:true});
 }catch{return deny('correlation_unavailable',{candidate:false});}
}
