// Production-only evidence intake. A verified callback is not activation.
// No existing paid-order or subscription writes, no provider charge API.
import {parseTrialSandboxNotification as parseProviderNotice} from './plus-trial-payfast-sandbox-intake.mjs';
import {verifyPayFastItnSignature} from './payfast-itn-signature-verification.js';
import {verifyPayFastItnWithServer} from './payfast-itn-server-validation.js';
import {verifyPayFastCloudflareSource} from './payfast-cloudflare-source-allowlist.js';
const enc=new TextEncoder(),hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join(''),bytes=h=>Uint8Array.from(h.match(/../g)||[],x=>parseInt(x,16));
const int=n=>Number.isSafeInteger(n)&&n>=0;
const digest=async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))));
const deny=(reason,status=403)=>({ok:false,reason,status,grantEntitlement:false});
export function liveTrialEvidenceReady(env){
 return env?.PAYFAST_TRIAL_LIVE_ITN_ENABLED==='true'&&env.PAYFAST_TRIAL_LIVE_DB_IDENTITY_VERIFIED==='true'&&env.PAYFAST_LIVE_ITN_ENABLED==='true'&&!!env.DB&&typeof env.DB.prepare==='function'&&env.DB!==env.PAYFAST_SANDBOX_DB&&/^\d{8,16}$/.test(env.PAYFAST_LIVE_MERCHANT_ID||'')&&env.PAYFAST_LIVE_MERCHANT_ID!==env.PAYFAST_SANDBOX_MERCHANT_ID&&typeof env.PAYFAST_LIVE_PASSPHRASE==='string'&&!!env.PAYFAST_LIVE_PASSPHRASE.trim()&&typeof env.PAYFAST_LIVE_ALLOWED_CIDRS==='string'&&!!env.PAYFAST_LIVE_ALLOWED_CIDRS.trim()&&/^[a-fA-F0-9]{64}$/.test(env.PAYFAST_TRIAL_LIVE_VAULT_KEY||'')&&env.PAYFAST_TRIAL_LIVE_VAULT_KEY.toLowerCase()!==(env.PAYFAST_TRIAL_SANDBOX_VAULT_KEY||'').toLowerCase();
}
async function seal(e,secret){
 const key=await crypto.subtle.importKey('raw',bytes(secret),'AES-GCM',false,['encrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode('KIN-live-trial-v1:'+e.reference+':'+e.merchantId+':'+e.providerPaymentId)},key,enc.encode(e.token));
 return hex(iv)+':'+hex(new Uint8Array(cipher));
}
export async function captureLiveTrialEvidence({env,request,raw,nowMs=Date.now(),fetchImpl=fetch}={}){
 if(!liveTrialEvidenceReady(env)||!int(nowMs))return deny('live_trial_intake_disabled',503);
 try{
  // Reuse the pure strict form decoder only; never use sandbox credentials,
  // sandbox validation, sandbox records or its synthetic entitlement.
  const e=parseProviderNotice(raw);
  if(!e||!e.reference.startsWith('kin_live_trial_'))return deny('invalid_notification',400);
  if(e.merchantId!==env.PAYFAST_LIVE_MERCHANT_ID)return deny('merchant_mismatch');
  if(!verifyPayFastCloudflareSource({request,allowedCidrs:env.PAYFAST_LIVE_ALLOWED_CIDRS}).verified)return deny('source_rejected');
  if(!verifyPayFastItnSignature({raw,passphrase:env.PAYFAST_LIVE_PASSPHRASE}).verified)return deny('signature_rejected');
  const db=env.DB;
  const r=await db.prepare("SELECT t.reference,t.member_id,t.status,t.plan,t.notice_ms,t.recurring_minor,t.billing_date,t.earliest_charge_ms,t.cancel_requested_ms FROM plus_trial_reservations t JOIN members m ON m.id=t.member_id WHERE t.reference=? AND t.brand='KIN'").bind(e.reference).first();
  if(!r||r.reference!==e.reference||typeof r.member_id!=='string'||/^(trial-qa-|wellbeing-prod-qa-)/.test(r.member_id)||!['monthly','annual'].includes(r.plan)||!int(r.notice_ms)||!int(r.earliest_charge_ms)||!int(r.recurring_minor)||r.recurring_minor<500)return deny('reservation_unavailable');
  const confirmation=await verifyPayFastItnWithServer({raw,environment:'live',fetchImpl});
  if(!confirmation.verified)return deny('provider_confirmation_failed',confirmation.reason==='provider_unavailable'?503:403);
  const mandate=await digest('KIN-live-trial-mandate-v1:'+e.token);
  const fingerprint=await digest(JSON.stringify([e.reference,e.providerPaymentId,e.merchantId,e.amountMinor,mandate,e.billingDate]));
  let classification;
  if(e.billingDate!==null&&e.billingDate!==r.billing_date)classification='billing_date_mismatch';
  else if(e.amountMinor===0)classification=r.status!=='reserved'||r.cancel_requested_ms!==null||nowMs<r.notice_ms||nowMs+604800000>r.earliest_charge_ms?'late_or_ineligible_setup':'zero_setup_observed';
  else if(e.amountMinor!==r.recurring_minor)classification='amount_mismatch';
  else classification=nowMs<r.earliest_charge_ms?'early_receipt_observed':'positive_receipt_observed';
  const sealed=await seal(e,env.PAYFAST_TRIAL_LIVE_VAULT_KEY);
  // Retain distinct mandates even when a prior mandate already exists.
  // Never acknowledge a conflicting provider payment ID or an uncertain write.
  try{await db.prepare("INSERT INTO plus_trial_live_provider_evidence (provider_payment_ref,trial_reference,merchant_id,amount_minor,mandate_digest,sealed_mandate,billing_date,classification,fingerprint,observed_ms,verification_method) VALUES (?,?,?,?,?,?,?,?,?,?,'payfast_live_itn_and_server_validation') ON CONFLICT DO NOTHING").bind(e.providerPaymentId,e.reference,e.merchantId,e.amountMinor,mandate,sealed,e.billingDate,classification,fingerprint,nowMs).run();}catch{}
  const saved=await db.prepare("SELECT fingerprint FROM plus_trial_live_provider_evidence WHERE provider_payment_ref=?").bind(e.providerPaymentId).first();
  if(!saved)return deny('evidence_not_committed',503);
  if(saved.fingerprint!==fingerprint)return deny('conflicting_payment_reference',409);
  return {ok:true,status:200,reason:'live_trial_evidence_recorded',grantEntitlement:false};
 }catch{return deny('live_trial_evidence_unavailable',503);}
}
