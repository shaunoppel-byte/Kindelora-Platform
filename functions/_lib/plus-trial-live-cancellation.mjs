// Cancel only the authenticated member's own live trial mandate. Never charge.
// Keep cancellation available independently of new trial checkout/activation flags.
import {md5} from './payfast-md5.js';
const enc=new TextEncoder(),hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join(''),bytes=h=>Uint8Array.from(h.match(/../g)||[],x=>parseInt(x,16));
const int=n=>Number.isSafeInteger(n)&&n>=0;
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s);
const encode=s=>encodeURIComponent(s).replace(/%20/g,'+').replace(/[!'()*~]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const deny=reason=>({ok:false,reason,confirmed:false});
export function cancellationReady(env){
 return env?.PAYFAST_TRIAL_LIVE_CANCELLATION_ENABLED==='true'&&env.PAYFAST_TRIAL_LIVE_DB_IDENTITY_VERIFIED==='true'&&!!env.DB&&typeof env.DB.prepare==='function'&&env.DB!==env.PAYFAST_SANDBOX_DB&&/^\d{8}$/.test(env.PAYFAST_LIVE_MERCHANT_ID||'')&&env.PAYFAST_LIVE_MERCHANT_ID!==env.PAYFAST_SANDBOX_MERCHANT_ID&&typeof env.PAYFAST_LIVE_PASSPHRASE==='string'&&!!env.PAYFAST_LIVE_PASSPHRASE.trim()&&/^[a-fA-F0-9]{64}$/.test(env.PAYFAST_TRIAL_LIVE_VAULT_KEY||'')&&env.PAYFAST_TRIAL_LIVE_VAULT_KEY.toLowerCase()!==(env.PAYFAST_TRIAL_SANDBOX_VAULT_KEY||'').toLowerCase();
}
async function openMandate(e,secret){
 if(!/^[a-f0-9]{24}:[a-f0-9]{104}$/.test(e.sealed_mandate))throw Error('invalid_vault');
 const [iv,cipher]=e.sealed_mandate.split(':');
 const key=await crypto.subtle.importKey('raw',bytes(secret),'AES-GCM',false,['decrypt']);
 const token=new TextDecoder('utf-8',{fatal:true}).decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv),additionalData:enc.encode('KIN-live-trial-v1:'+e.trial_reference+':'+e.merchant_id+':'+e.provider_payment_ref)},key,bytes(cipher)));
 if(!uuid(token)||hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('KIN-live-trial-mandate-v1:'+token))))!==e.mandate_digest)throw Error('invalid_mandate');
 return token;
}
async function requestProvider(env,token,action,clock,fetchImpl){
 const now=clock();if(!int(now)||!['fetch','cancel'].includes(action))return null;
 const h={'merchant-id':env.PAYFAST_LIVE_MERCHANT_ID,version:'v1',timestamp:new Date(now).toISOString().slice(0,19)+'+00:00'};
 const values={...h,passphrase:env.PAYFAST_LIVE_PASSPHRASE.trim()};
 h.signature=md5(Object.keys(values).sort().map(k=>k+'='+encode(values[k])).join('&'));
 try{
  const r=await fetchImpl('https://api.payfast.co.za/subscriptions/'+token+'/'+action,{method:action==='fetch'?'GET':'PUT',headers:{...h,accept:'application/json'},cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(8000)});
  if(r.status!==200||!r.ok)return null;
  const raw=await r.text();if(raw.length>16384)return null;const d=JSON.parse(raw);
  if(d.code!==200||d.status!=='success')return null;
  if(action==='cancel')return d.data?.response===true?'acknowledged':null;
  const v=d.data?.response;
  if(v?.token!==token)return null;
  if(v.status_text==='CANCELLED'||v.status_text==='CANCELED')return 'cancelled';
  if(v.status===1&&v.status_text==='ACTIVE')return 'active';
  return null;
 }catch{return null;}
}
export async function cancelLiveTrial({env,verifiedMemberId,reference,clock=()=>Date.now(),fetchImpl=fetch}={}){
 if(!cancellationReady(env)||!/^[A-Za-z0-9_-]{8,128}$/.test(verifiedMemberId||'')||/^(trial-qa-|wellbeing-prod-qa-)/.test(verifiedMemberId)||!/^kin_live_trial_[A-Za-z0-9_-]{1,112}$/.test(reference||''))return deny('cancellation_unavailable');
 const db=env.DB;
 const read=()=>db.prepare("SELECT t.status,t.accepted_ms,t.cancel_requested_ms,t.provider_cancelled_ms FROM plus_trial_reservations t JOIN members m ON m.id=t.member_id WHERE t.reference=? AND t.member_id=? AND t.brand='KIN' AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL").bind(reference,verifiedMemberId).first();
 const pending=()=>({ok:true,reason:'cancellation_pending',confirmed:false,knownMandatesConfirmed:false});
 try{
  let row=await read();const now=clock();
  if(!row||!int(now)||now<row.accepted_ms)return deny('trial_not_found');
  // Do not cancel a mandate already converted into a paid membership through
  // this separate trial endpoint. Paid membership management must own that path.
  const converted=await db.prepare("SELECT 1 AS present FROM plus_trial_verified_conversions WHERE trial_reference=?").bind(reference).first();
  if(converted)return deny('paid_membership_management_required');
  if(['reserved','trialing','expired'].includes(row.status)){
   try{await db.prepare("UPDATE plus_trial_reservations SET status='cancel_pending',cancel_requested_ms=? WHERE reference=? AND member_id=? AND status IN ('reserved','trialing','expired') AND NOT EXISTS (SELECT 1 FROM plus_trial_verified_conversions WHERE trial_reference=?)").bind(now,reference,verifiedMemberId,reference).run();}catch{}
   row=await read();
  }
  if(!row||!['cancel_pending','cancelled'].includes(row.status)||!int(row.cancel_requested_ms))return deny('cancellation_intent_unconfirmed');
  // One bounded mandate per request. A future callback/worker must reconcile
  // late or additional mandates; no claim that an unknown token is cancelled.
  const e=await db.prepare("SELECT e.* FROM plus_trial_live_provider_evidence e WHERE e.trial_reference=? AND NOT EXISTS (SELECT 1 FROM plus_trial_live_cancel_confirmations c WHERE c.trial_reference=e.trial_reference AND c.mandate_digest=e.mandate_digest) ORDER BY e.observed_ms,e.provider_payment_ref LIMIT 1").bind(reference).first();
  if(e){
   if(e.merchant_id!==env.PAYFAST_LIVE_MERCHANT_ID)return pending();
   const token=await openMandate(e,env.PAYFAST_TRIAL_LIVE_VAULT_KEY);
   const initial=await requestProvider(env,token,'fetch',clock,fetchImpl);
   let state=initial;
   if(initial==='active'){
    // An ambiguous PUT is never interpreted as success; only a separate GET.
    await requestProvider(env,token,'cancel',clock,fetchImpl);
    state=await requestProvider(env,token,'fetch',clock,fetchImpl);
   }
   if(state!=='cancelled')return pending();
   const observed=clock();if(!int(observed)||observed<row.cancel_requested_ms||observed<e.observed_ms)return pending();
   try{await db.prepare("INSERT INTO plus_trial_live_cancel_confirmations (trial_reference,mandate_digest,provider_payment_ref,confirmed_ms,verification_method) VALUES (?,?,?,?,'payfast_live_independent_cancel_fetch') ON CONFLICT DO NOTHING").bind(reference,e.mandate_digest,e.provider_payment_ref,observed).run();}catch{}
   const confirmed=await db.prepare("SELECT confirmed_ms FROM plus_trial_live_cancel_confirmations WHERE trial_reference=? AND mandate_digest=?").bind(reference,e.mandate_digest).first();
   if(!int(confirmed?.confirmed_ms))return pending();
  }
  const tally=()=>db.prepare("SELECT COUNT(*) AS observed, SUM(CASE WHEN c.mandate_digest IS NULL THEN 1 ELSE 0 END) AS outstanding FROM plus_trial_live_provider_evidence e LEFT JOIN plus_trial_live_cancel_confirmations c ON c.trial_reference=e.trial_reference AND c.mandate_digest=e.mandate_digest WHERE e.trial_reference=?").bind(reference).first();
  let count=await tally();
  if(!count?.observed||count.outstanding!==0)return pending();
  if(row.status==='cancel_pending'){
   const at=clock();if(!int(at)||at<row.cancel_requested_ms)return pending();
   try{await db.prepare("UPDATE plus_trial_reservations SET status='cancelled',provider_cancelled_ms=? WHERE reference=? AND member_id=? AND status='cancel_pending'").bind(at,reference,verifiedMemberId).run();}catch{}
  }
  row=await read();count=await tally();
  if(row?.status!=='cancelled'||!count?.observed||count.outstanding!==0)return pending();
  return {ok:true,reason:'known_mandates_cancelled',confirmed:true,knownMandatesConfirmed:true};
 }catch{return deny('cancellation_unavailable');}
}
