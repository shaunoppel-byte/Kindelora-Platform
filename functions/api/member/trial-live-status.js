// Read-only management remains available when new checkout is disabled.
import {reply,ready,member} from './_auth.js';
import {readVerifiedLiveTrialAccess} from '../../_lib/plus-trial-live-access.mjs';
import {verifyPlusEntitlement} from '../../_lib/plus-entitlement.js';
const origin='https://kindelora.pages.dev';
export async function onRequestGet({request,env}={}){
 const fail=(status,reason)=>reply({ok:false,reason},status);
 if(!request||!ready(env)||env.PAYFAST_TRIAL_LIVE_DB_IDENTITY_VERIFIED!=='true'||env.DB===env.PAYFAST_SANDBOX_DB)return fail(503,'trial_status_unavailable');
 if(new URL(request.url).origin!==origin)return fail(403,'invalid_origin');
 try{
  const user=await member(request,env);if(!user)return fail(401,'authentication_required');
  const url=new URL(request.url),ref=url.searchParams.get('reference');
  if(ref!==null&&!/^kin_live_trial_[a-f0-9]{48}$/.test(ref))return fail(400,'invalid_reference');
  const db=env.DB;
  const r=await db.prepare("SELECT t.reference,t.plan,t.recurring_minor,t.billing_date,t.trial_start_ms,t.trial_end_ms,t.status,t.cancel_requested_ms,EXISTS(SELECT 1 FROM plus_trial_verified_conversions c WHERE c.trial_reference=t.reference) AS converted,EXISTS(SELECT 1 FROM plus_trial_live_provider_evidence e WHERE e.trial_reference=t.reference) AS mandate_observed,EXISTS(SELECT 1 FROM plus_trial_live_provider_evidence e WHERE e.trial_reference=t.reference AND NOT EXISTS (SELECT 1 FROM plus_trial_live_cancel_confirmations k WHERE k.trial_reference=t.reference AND k.mandate_digest=e.mandate_digest)) AS outstanding FROM plus_trial_reservations t WHERE t.member_id=? AND t.brand='KIN' AND (? IS NULL OR t.reference=?)").bind(user.id,ref,ref).first();
  if(!r)return reply({ok:true,found:false});
  const trial=await readVerifiedLiveTrialAccess({db,env,verifiedMemberId:user.id});
  const paid=r.converted===1?await verifyPlusEntitlement({db,verifiedIdentitySubject:user.id}):null;
  const pending=r.cancel_requested_ms!==null&&(r.status!=='cancelled'||r.mandate_observed!==1||r.outstanding===1);
  const state=r.converted===1?'paid_membership':pending?'cancellation_pending':r.status==='cancelled'?'cancelled':trial.entitled?'trial_active':r.status==='reserved'?'awaiting_setup':'trial_not_active';
  return reply({ok:true,found:true,reference:r.reference,plan:r.plan,recurringMinor:r.recurring_minor,billingDate:r.billing_date,trialEndsAtMs:r.trial_end_ms,state,trialActive:trial.entitled===true,paidAccess:paid?.entitled===true,canCancel:r.converted!==1&&state!=='cancelled',cancelConfirmed:state==='cancelled'});
 }catch{return fail(503,'trial_status_unavailable');}
}
export const onRequestPost=()=>reply({ok:false,reason:'method_not_allowed'},405,{allow:'GET'});
