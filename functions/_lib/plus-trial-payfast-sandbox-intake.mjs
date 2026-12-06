// Real sandbox ITN evidence intake, separate from synthetic lifecycle and all
// live ledgers. A verified notification is NOT proof of future billing schedule,
// successful cancellation, activation timestamp, or paid membership.
import {verifyPayFastItnSignature} from './payfast-itn-signature-verification.js';
import {verifyPayFastItnWithServer} from './payfast-itn-server-validation.js';
import {verifyPayFastCloudflareSource} from './payfast-cloudflare-source-allowlist.js';
import {sealSandboxToken} from './plus-trial-sandbox-token-vault.mjs';
const deny=(reason,status=403)=>({ok:false,reason,status,grantEntitlement:false});
const ref=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(s);
const int=n=>Number.isSafeInteger(n)&&n>=0;
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
export function parseTrialSandboxNotification(raw){
 if(typeof raw!=='string'||!raw||new TextEncoder().encode(raw).byteLength>16384||/%(?![a-fA-F0-9]{2})/.test(raw))return null;
 const v=Object.create(null);let n=0;
 for(const [k,value] of new URLSearchParams(raw)){
  if(++n>64||!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(k)||Object.hasOwn(v,k)||value.length>2048||value.includes('\uFFFD')||k==='passphrase')return null;
  v[k]=value;
 }
 if(!ref(v.m_payment_id)||!/^[-A-Za-z0-9_]{1,128}$/.test(v.pf_payment_id||'')||!/^\d{8,16}$/.test(v.merchant_id||'')||!/^[a-fA-F0-9]{32}$/.test(v.signature||'')||v.payment_status!=='COMPLETE'||!/^[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}$/.test(v.token||'')||!/^[0-9]{1,9}(?:\.[0-9]{1,2}0?)?$/.test(v.amount_gross||''))return null;
 const [whole,fraction='']=v.amount_gross.split('.');
 const amount=Number(whole)*100+Number(fraction.padEnd(2,'0').slice(0,2));
 if(!int(amount)||amount>100000000)return null;
 const date=v.billing_date||null;
 if(date!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))return null;
 return {reference:v.m_payment_id,providerPaymentId:v.pf_payment_id,merchantId:v.merchant_id,amountMinor:amount,token:v.token.toLowerCase(),billingDate:date};
}
export async function captureTrialSandboxItn({db,productionDb,env,request,raw,fetchImpl,nowMs=Date.now()}={}){
 if(env?.PAYFAST_TRIAL_SANDBOX_ITN_ENABLED!=='true'||env?.PAYFAST_SANDBOX_ISOLATED_DB_ENABLED!=='true'||!productionDb||!db||db===productionDb||db!==env.PAYFAST_SANDBOX_DB||typeof db.prepare!=='function'||!int(nowMs))return deny('sandbox_disabled',503);
 try{
  const e=parseTrialSandboxNotification(raw);
  if(!e)return deny('invalid_notification',400);
  if(e.merchantId!==env.PAYFAST_SANDBOX_MERCHANT_ID)return deny('merchant_mismatch');
  if(!verifyPayFastCloudflareSource({request,allowedCidrs:env.PAYFAST_SANDBOX_ALLOWED_CIDRS}).verified)return deny('source_rejected');
  if(!verifyPayFastItnSignature({raw,passphrase:env.PAYFAST_SANDBOX_PASSPHRASE}).verified)return deny('signature_rejected');
  const reservation=await db.prepare("SELECT member_ref,reference,plan,recurring_minor,billing_date,earliest_charge_ms FROM kin_sandbox_trial_reservations WHERE reference=?").bind(e.reference).first();
  if(!reservation||!/^trial-qa-[a-z0-9-]{8,80}$/.test(reservation.member_ref||'')||reservation.reference!==e.reference||!['monthly','annual'].includes(reservation.plan)||!int(reservation.recurring_minor)||reservation.recurring_minor<500||!int(reservation.earliest_charge_ms))return deny('reservation_unavailable');
  const confirmation=await verifyPayFastItnWithServer({raw,environment:'sandbox',fetchImpl});
  if(!confirmation.verified)return deny('provider_confirmation_failed',confirmation.reason==='provider_unavailable'?503:403);
  const tokenHash=await digest('KIN-sandbox-trial-mandate-v1:'+e.token);
  // No plaintext token or callback body is retained. The encrypted token vault
  // is separately gated and only usable for isolated sandbox cleanup.
  const reason=e.amountMinor===0?'zero_setup_observed':e.amountMinor!==reservation.recurring_minor?'amount_mismatch':nowMs<reservation.earliest_charge_ms?'early_receipt_observed':'positive_receipt_observed';
  const dateMismatch=e.billingDate!==null&&e.billingDate!==reservation.billing_date;
  const classification=dateMismatch?'billing_date_mismatch':reason;
  const fingerprint=await digest(JSON.stringify([e.reference,e.providerPaymentId,e.merchantId,e.amountMinor,tokenHash,e.billingDate]));
  try{await db.prepare("INSERT INTO kin_sandbox_trial_provider_evidence (provider_payment_ref,trial_reference,merchant_id,amount_minor,mandate_digest,billing_date,classification,fingerprint,observed_ms) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING").bind(e.providerPaymentId,e.reference,e.merchantId,e.amountMinor,tokenHash,e.billingDate,classification,fingerprint,nowMs).run();}catch{/* Readback resolves ambiguous writes. */}
  const saved=await db.prepare("SELECT fingerprint FROM kin_sandbox_trial_provider_evidence WHERE provider_payment_ref=?").bind(e.providerPaymentId).first();
  if(!saved)return deny('evidence_not_committed',503);
  if(saved.fingerprint!==fingerprint)return deny('conflicting_payment_reference',409);
  if(env.PAYFAST_TRIAL_SANDBOX_HOSTED_ENABLED==='true'){
   const existing=await db.prepare("SELECT mandate_digest,merchant_id FROM kin_sandbox_trial_token_vault WHERE trial_reference=?").bind(e.reference).first();
   if(existing&&(existing.mandate_digest!==tokenHash||existing.merchant_id!==e.merchantId))return deny('conflicting_mandate',409);
   if(!existing){
    const sealed=await sealSandboxToken({token:e.token,reference:e.reference,merchant:e.merchantId,secret:env.PAYFAST_TRIAL_SANDBOX_VAULT_KEY});
    await db.prepare("INSERT INTO kin_sandbox_trial_token_vault (trial_reference,merchant_id,mandate_digest,sealed_token,observed_ms) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING").bind(e.reference,e.merchantId,tokenHash,sealed,nowMs).run();
   }
   const vault=await db.prepare("SELECT mandate_digest,merchant_id FROM kin_sandbox_trial_token_vault WHERE trial_reference=?").bind(e.reference).first();
   if(!vault||vault.mandate_digest!==tokenHash||vault.merchant_id!==e.merchantId)return deny('vault_unavailable',503);
  }
  return {ok:true,status:200,reason:'sandbox_evidence_recorded',grantEntitlement:false,commercialAccess:false};
 }catch{return deny('sandbox_evidence_unavailable',503);}
}
