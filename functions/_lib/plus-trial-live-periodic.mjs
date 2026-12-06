// One bounded reconciliation per authenticated scheduler request, no charge API.
// Lexical cursor avoids starvation. The next cycle starts at the beginning.
import {liveTrialReconciliationReady,reconcileLiveTrial} from './plus-trial-live-reconciliation.mjs';
const valid=s=>typeof s==='string'&&/^kin_live_trial_[A-Za-z0-9_-]{1,112}$/.test(s);
export async function runTrialRecoveryStep({env,cursor=null,clock=()=>Date.now(),fetchImpl=fetch,readOnly=false}={}){
 if(env?.PAYFAST_TRIAL_LIVE_PERIODIC_RUNNER_ENABLED!=='true'||!liveTrialReconciliationReady(env))return {ok:false,state:'disabled'};
 if(cursor!==null&&!valid(cursor))return {ok:false,state:'invalid_cursor'};
 try{
  const row=await env.DB.prepare("SELECT t.reference FROM plus_trial_reservations t WHERE t.brand='KIN' AND t.reference>? AND NOT EXISTS (SELECT 1 FROM plus_trial_verified_conversions c WHERE c.trial_reference=t.reference) AND EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence e WHERE e.trial_reference=t.reference) AND (t.status='reserved' OR EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence e WHERE e.trial_reference=t.reference AND e.amount_minor>0) OR (t.status IN ('cancel_pending','cancelled','expired') AND EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence e WHERE e.trial_reference=t.reference AND NOT EXISTS (SELECT 1 FROM plus_trial_live_cancel_confirmations c WHERE c.trial_reference=e.trial_reference AND c.mandate_digest=e.mandate_digest))) OR (t.status='trialing' AND EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence e WHERE e.trial_reference=t.reference AND (e.classification<>'zero_setup_observed' OR e.mandate_digest<>t.provider_mandate_ref)))) ORDER BY t.reference LIMIT 1").bind(cursor??'').first();
  if(!row)return {ok:true,done:true};
  if(readOnly)return {ok:false,state:'unexpected_live_candidate'};
  if(!valid(row.reference))return {ok:false,state:'invalid_record'};
  const r=await reconcileLiveTrial({env,reference:row.reference,clock,fetchImpl});
  return {ok:true,done:false,nextCursor:row.reference,state:r.state,complete:r.complete===true};
 }catch{return {ok:false,state:'recovery_unavailable'};}
}

// Reviewed main push can verify the exact production queue query without processing a mandate.
export async function verifyStagedRecovery(env){
 if(env?.KINDELORA_LIVE_TRIAL_CHECKOUT_RELEASE_APPROVED==='true'||env?.KINDELORA_LIVE_TRIAL_ACCESS_RELEASE_APPROVED==='true')return {ok:false,state:'customer_release_enabled'};
 try{
  const count=await env.DB.prepare('SELECT COUNT(*) AS n FROM plus_trial_reservations').first();
  if(count?.n!==0)return {ok:false,state:'live_trials_present'};
  const r=await runTrialRecoveryStep({env,readOnly:true});
  return r.ok===true&&r.done===true?{ok:true,emptyQueueVerified:true,runnerEnabled:true}:{ok:false,state:'recovery_preflight_failed'};
 }catch{return {ok:false,state:'recovery_preflight_failed'};}
}
