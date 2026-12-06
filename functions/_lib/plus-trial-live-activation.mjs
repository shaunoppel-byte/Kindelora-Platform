// Production-only schedule verification. No charge, update or cancel capability.
import {md5} from './payfast-md5.js';
import {liveTrialEvidenceReady} from './plus-trial-live-evidence.mjs';
const DAY7=604800000,enc=new TextEncoder(),hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join(''),bytes=h=>Uint8Array.from(h.match(/../g)||[],x=>parseInt(x,16));
const int=n=>Number.isSafeInteger(n)&&n>=0;
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
const encode=s=>encodeURIComponent(s).replace(/%20/g,'+').replace(/[!'()*~]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const deny=reason=>({activated:false,reason,grantEntitlement:false});
async function openMandate(e,secret){
 if(!/^[a-f0-9]{24}:[a-f0-9]{104}$/.test(e.sealed_mandate))throw Error('invalid_vault');
 const [iv,cipher]=e.sealed_mandate.split(':');
 const key=await crypto.subtle.importKey('raw',bytes(secret),'AES-GCM',false,['decrypt']);
 const token=new TextDecoder('utf-8',{fatal:true}).decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv),additionalData:enc.encode('KIN-live-trial-v1:'+e.trial_reference+':'+e.merchant_id+':'+e.provider_payment_ref)},key,bytes(cipher)));
 if(!uuid(token)||hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('KIN-live-trial-mandate-v1:'+token))))!==e.mandate_digest)throw Error('invalid_mandate');
 return token;
}
export async function activateVerifiedLiveTrial({env,verifiedMemberId,reference,clock=()=>Date.now(),fetchImpl=fetch}={}){
 if(!liveTrialEvidenceReady(env)||env.PAYFAST_TRIAL_LIVE_SCHEDULE_VERIFICATION_ENABLED!=='true'||!/^\d{8}$/.test(env.PAYFAST_LIVE_MERCHANT_ID)||!/^[A-Za-z0-9_-]{8,128}$/.test(verifiedMemberId||'')||/^(trial-qa-|wellbeing-prod-qa-)/.test(verifiedMemberId)||!/^kin_live_trial_[A-Za-z0-9_-]{1,112}$/.test(reference||''))return deny('activation_disabled');
 const db=env.DB;
 const read=()=>db.prepare("SELECT t.status,t.trial_start_ms,t.trial_end_ms,a.provider_payment_ref,a.mandate_digest FROM plus_trial_reservations t JOIN plus_trial_live_verified_activation a ON a.trial_reference=t.reference WHERE t.reference=? AND t.member_id=? AND t.brand='KIN'").bind(reference,verifiedMemberId).first();
 try{
  const prior=await read();
  if(prior)return {activated:prior.status==='trialing',reason:prior.status==='trialing'?'already_activated':'not_active',grantEntitlement:false};
  const r=await db.prepare("SELECT t.reference,t.plan,t.recurring_minor,t.billing_date,t.earliest_charge_ms,t.notice_ms,e.* FROM plus_trial_reservations t JOIN members m ON m.id=t.member_id JOIN plus_trial_live_provider_evidence e ON e.trial_reference=t.reference WHERE t.reference=? AND t.member_id=? AND t.brand='KIN' AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL AND t.status='reserved' AND t.cancel_requested_ms IS NULL AND e.classification='zero_setup_observed' AND e.amount_minor=0 AND NOT EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence other WHERE other.trial_reference=t.reference AND (other.mandate_digest<>e.mandate_digest OR other.classification<>'zero_setup_observed')) ORDER BY e.observed_ms,e.provider_payment_ref LIMIT 1").bind(reference,verifiedMemberId).first();
  const before=clock();
  if(!r||r.merchant_id!==env.PAYFAST_LIVE_MERCHANT_ID||!int(before)||before<r.observed_ms||before<r.notice_ms||before+DAY7>r.earliest_charge_ms)return deny('eligible_setup_unavailable');
  const token=await openMandate(r,env.PAYFAST_TRIAL_LIVE_VAULT_KEY);
  const headers={'merchant-id':env.PAYFAST_LIVE_MERCHANT_ID,version:'v1',timestamp:new Date(before).toISOString().slice(0,19)+'+00:00'};
  const values={...headers,passphrase:env.PAYFAST_LIVE_PASSPHRASE.trim()};
  headers.signature=md5(Object.keys(values).sort().map(k=>k+'='+encode(values[k])).join('&'));
  const resp=await fetchImpl('https://api.payfast.co.za/subscriptions/'+token+'/fetch',{method:'GET',headers:{...headers,accept:'application/json'},cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(8000)});
  if(resp.status!==200||!resp.ok)return deny('provider_schedule_unavailable');
  const raw=await resp.text();if(raw.length>16384)return deny('invalid_schedule');
  const d=JSON.parse(raw),v=d.data?.response;
  if(d.code!==200||d.status!=='success'||v?.token!==token||v.status!==1||v.status_text!=='ACTIVE'||v.amount!==r.recurring_minor||v.frequency!==(r.plan==='monthly'?3:r.plan==='annual'?6:-1)||v.cycles!==0||v.cycles_complete!==0||typeof v.run_date!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(v.run_date))return deny('schedule_mismatch');
  const next=Date.parse(v.run_date),verified=clock();
  if(!int(verified)||verified<before||verified+DAY7>r.earliest_charge_ms||!int(next)||next<r.earliest_charge_ms||new Date(next+7200000).toISOString().slice(0,10)!==r.billing_date)return deny('schedule_timing_mismatch');
  // Activation begins only when both ITN and schedule are verified.
  // Trigger commits evidence and membership state atomically.
  try{await db.prepare("INSERT INTO plus_trial_live_verified_activation (trial_reference,provider_payment_ref,mandate_digest,setup_verified_ms,next_charge_ms,schedule_verified_ms,verification_method) VALUES (?,?,?,?,?,?,'payfast_live_itn_and_independent_schedule') ON CONFLICT DO NOTHING").bind(reference,r.provider_payment_ref,r.mandate_digest,verified,next,verified).run();}catch{}
  const saved=await read();
  if(saved?.status!=='trialing'||saved.mandate_digest!==r.mandate_digest||saved.provider_payment_ref!==r.provider_payment_ref||!int(saved.trial_start_ms)||saved.trial_end_ms!==saved.trial_start_ms+DAY7)return deny('activation_not_committed');
  return {activated:true,reason:'verified_schedule_committed',grantEntitlement:false};
 }catch{return deny('activation_unavailable');}
}
