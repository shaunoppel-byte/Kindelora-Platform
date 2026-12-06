// Release QA for the one already-created owner sandbox mandate. No production
// writes, customer references, charge API, emails or new handovers.
import {executeHostedSandboxTrial,sandboxHostedReady} from './plus-trial-hosted-sandbox.mjs';
const targetPrefix='kin_trial_ae85dfa8df8b57407aabf35ca01ef';
const valid=s=>typeof s==='string'&&/^kin_trial_[a-f0-9]{48}$/.test(s)&&s.startsWith(targetPrefix);
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
export async function finishExistingSandboxQA({env,clock=()=>Date.now(),fetchImpl=fetch}={}){
 const fail=state=>({ok:false,state,sandboxOnly:true});
 if(!sandboxHostedReady(env)||typeof env.FINANCE_OWNER_MEMBER_ID!=='string'||typeof env.MEMBER_AUTH_PEPPER!=='string'||env.MEMBER_AUTH_PEPPER.length<32)return fail('sandbox_unavailable');
 try{
  const owner=await hash('KIN-sandbox-owner-v1:'+env.FINANCE_OWNER_MEMBER_ID+':'+env.MEMBER_AUTH_PEPPER);
  const db=env.PAYFAST_SANDBOX_DB;
  const rows=await db.prepare("SELECT DISTINCT r.reference FROM kin_sandbox_trial_reservations r JOIN kin_sandbox_trial_offers o ON o.trial_reference=r.reference JOIN kin_sandbox_trial_hosted_handoffs h ON h.trial_reference=r.reference JOIN kin_sandbox_trial_token_vault v ON v.trial_reference=r.reference JOIN kin_sandbox_trial_provider_evidence e ON e.trial_reference=r.reference AND e.mandate_digest=v.mandate_digest AND e.merchant_id=v.merchant_id WHERE o.owner_subject=? AND r.reference LIKE ? AND r.member_ref LIKE 'trial-qa-%' AND v.merchant_id=? AND e.classification='zero_setup_observed' AND e.amount_minor=0 ORDER BY r.reference LIMIT 2").bind(owner,targetPrefix+'%',env.PAYFAST_SANDBOX_MERCHANT_ID).all();
  if(rows?.success!==true||rows.results?.length!==1||!valid(rows.results[0].reference))return fail('exact_test_unavailable');
  const reference=rows.results[0].reference,call=action=>executeHostedSandboxTrial({env,ownerId:env.FINANCE_OWNER_MEMBER_ID,reference,action,nowMs:clock(),clock,fetchImpl});
  const initial=await call('status');
  if(initial.ok!==true||initial.providerObserved!==true||initial.providerLookupAvailable!==true)return fail('provider_lookup_unavailable');
  if(initial.cancelled!==true&&initial.scheduleVerified!==true)return fail('schedule_unverified');
  // Same owner-scoped cancellation path as the existing browser action.
  const final=await call('cancel');
  if(final.ok!==true||final.cancelled!==true||final.cancellationPending!==false)return fail('cancellation_unconfirmed');
  const saved=await db.prepare("SELECT confirmed_ms FROM kin_sandbox_trial_cancel_requests WHERE trial_reference=?").bind(reference).first();
  if(!Number.isSafeInteger(saved?.confirmed_ms)||saved.confirmed_ms<0)return fail('cancellation_not_persisted');
  return {ok:true,sandboxOnly:true,providerObserved:true,providerCancellationConfirmed:true};
 }catch{return fail('sandbox_qa_unavailable');}
}
