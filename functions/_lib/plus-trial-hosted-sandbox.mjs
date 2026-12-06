// Owner-operated hosted PayFast SANDBOX only. No live payment or real trial entitlement.
import {issueTrustedSandboxFxQuote} from './payfast-sandbox-trusted-fx.js';
import {sandboxTrialOffer,reserveSandboxTrial} from './plus-trial-sandbox-reservation.mjs';
import {signPayfastForm} from './payfast-form-signature.mjs';
import {openSandboxToken} from './plus-trial-sandbox-token-vault.mjs';
import {sandboxSubscriptionRequest,matchSandboxSchedule} from './plus-trial-sandbox-provider-api.mjs';
import {sandboxTrialNotice,sandboxNoticeConfigured} from './plus-trial-sandbox-notice.mjs';
const ref=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(s);
const int=n=>Number.isSafeInteger(n)&&n>=0;
const deny=(reason,status=409)=>({ok:false,reason,status,environment:'sandbox',grantEntitlement:false});
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
export function sandboxHostedReady(env){
 const db=env?.PAYFAST_SANDBOX_DB;
 return sandboxNoticeConfigured(env)&&!!db&&!!env.DB&&db!==env.DB&&typeof db.prepare==='function'&&['PAYFAST_TRIAL_SANDBOX_HOSTED_ENABLED','PAYFAST_TRIAL_SANDBOX_RESERVATION_ENABLED','PAYFAST_TRIAL_SANDBOX_ITN_ENABLED','PAYFAST_SANDBOX_ISOLATED_DB_ENABLED','PAYFAST_TRIAL_SANDBOX_DB_IDENTITY_VERIFIED'].every(k=>env[k]==='true')&&/^[0-9]{8}$/.test(env.PAYFAST_SANDBOX_MERCHANT_ID||'')&&env.PAYFAST_SANDBOX_MERCHANT_ID!==env.PAYFAST_LIVE_MERCHANT_ID&&typeof env.PAYFAST_SANDBOX_MERCHANT_KEY==='string'&&env.PAYFAST_SANDBOX_MERCHANT_KEY.length>=8&&typeof env.PAYFAST_SANDBOX_PASSPHRASE==='string'&&!!env.PAYFAST_SANDBOX_PASSPHRASE.trim()&&typeof env.PAYFAST_SANDBOX_ALLOWED_CIDRS==='string'&&!!env.PAYFAST_SANDBOX_ALLOWED_CIDRS.trim()&&/^[a-fA-F0-9]{64}$/.test(env.PAYFAST_TRIAL_SANDBOX_VAULT_KEY||'');
}
const quoteFrom=r=>({source:'server_verified',environment:'sandbox',plan:r.plan,usdMinor:r.usd_minor,zarMinor:r.zar_minor,settlementCurrency:'ZAR',fxReference:r.quote_ref,issuedAtMs:r.issued_ms,expiresAtMs:r.expires_ms});
const publicOffer=o=>({quoteRef:o.quoteRef,reference:o.reference,plan:o.plan,initialMinor:0,recurringMinor:o.recurringMinor,currency:'ZAR',trialDays:7,billingDate:o.billingDate,earliestChargeMs:o.earliestChargeMs,expiresAtMs:o.latestActivationMs,termsVersion:o.termsVersion});
const ownerKey=(id,env)=>digest('KIN-sandbox-owner-v1:'+id+':'+env.MEMBER_AUTH_PEPPER);
export async function executeHostedSandboxTrial({env,ownerId,ownerEmail,action,plan,quoteRef,reference,explicit,termsVersion,proof,nowMs=Date.now(),clock=()=>Date.now(),fetchImpl=fetch}={}){
 if(!sandboxHostedReady(env)||!ref(ownerId)||ownerId!==env.FINANCE_OWNER_MEMBER_ID||!int(nowMs))return deny('sandbox_unavailable',503);
 const db=env.PAYFAST_SANDBOX_DB;
 try{
  const owner=await ownerKey(ownerId,env);
  if(action==='resume'){
   if(!ref(reference))return deny('invalid_request',400);
   const r=await db.prepare("SELECT o.*,r.reference AS reserved_reference FROM kin_sandbox_trial_offers o LEFT JOIN kin_sandbox_trial_reservations r ON r.reference=o.trial_reference WHERE o.trial_reference=? AND o.owner_subject=?").bind(reference,owner).first();
   if(!r)return deny('reservation_not_found',404);
   // A notice link is not a payment return. Resume only the owner's
   // unexpired, unreserved quote. Never regenerate a signed handoff.
   if(r.reserved_reference===reference)return {ok:true,environment:'sandbox',stage:'verification',reference,grantEntitlement:false};
   const o=sandboxTrialOffer({quote:quoteFrom(r),memberRef:r.member_ref,reference:r.trial_reference,nowMs});
   if(!o.ok)return {ok:true,environment:'sandbox',stage:'expired',reference,grantEntitlement:false};
   return {ok:true,environment:'sandbox',stage:'review',offer:publicOffer(o),grantEntitlement:false};
  }
  if(action==='quote'){
   if(!['monthly','annual'].includes(plan))return deny('invalid_plan',400);
   const id=random(),quoteId='trialfx_'+id,trialId='kin_trial_'+id,memberId='trial-qa-'+id;
   const fx=await issueTrustedSandboxFxQuote({plan,nowMs,reference:quoteId,fxEndpoint:env.PAYFAST_SANDBOX_FX_ENDPOINT??'https://api.frankfurter.dev/v1/latest?base=USD&symbols=ZAR',fetchImpl});
   if(!fx.ok)return deny('quote_unavailable',503);
   const o=sandboxTrialOffer({quote:fx.quote,memberRef:memberId,reference:trialId,nowMs});
   if(!o.ok)return deny('quote_unavailable',503);
   const result=await db.prepare("INSERT INTO kin_sandbox_trial_offers (quote_ref,trial_reference,member_ref,owner_subject,plan,usd_minor,zar_minor,issued_ms,expires_ms) VALUES (?,?,?,?,?,?,?,?,?)").bind(quoteId,trialId,memberId,owner,plan,fx.quote.usdMinor,fx.quote.zarMinor,fx.quote.issuedAtMs,fx.quote.expiresAtMs).run();
   if(result?.success!==true||result.meta?.changes!==1)return deny('quote_persistence_failed',503);
   return {ok:true,environment:'sandbox',offer:publicOffer(o),grantEntitlement:false};
  }
  if(['notice','verify-notice','confirm-receipt','start'].includes(action)){
   if(!ref(quoteRef)||explicit!==true||typeof termsVersion!=='string')return deny('explicit_consent_required',400);
   const r=await db.prepare("SELECT * FROM kin_sandbox_trial_offers WHERE quote_ref=? AND owner_subject=?").bind(quoteRef,owner).first();
   if(!r)return deny('quote_not_found',404);
   const quote=quoteFrom(r),o=sandboxTrialOffer({quote,memberRef:r.member_ref,reference:r.trial_reference,nowMs});
   if(!o.ok||termsVersion!==o.termsVersion)return deny('quote_expired_or_changed');
   const mail=await sandboxTrialNotice({db,env,owner,ownerEmail,offer:o,action:action==='notice'?'send':action==='verify-notice'?'verify':action==='confirm-receipt'?'confirm-receipt':'read',explicit,proof,nowMs,clock,fetchImpl});
   if(!mail.ok)return deny(mail.reason);
   if(action!=='start')return {ok:true,environment:'sandbox',noticeAccepted:mail.noticeAccepted,noticeDelivered:mail.noticeDelivered,grantEntitlement:false};
   if(!mail.noticeDelivered)return deny('verified_notice_required');
   const consent={...o,explicit:true,acceptedAtMs:mail.acceptedAtMs};
   const notice={environment:'sandbox',verified:true,reference:o.reference,billingDate:o.billingDate,recurringMinor:o.recurringMinor,deliveredAtMs:mail.deliveredAtMs,evidenceRef:mail.evidenceRef};
   const reserved=await reserveSandboxTrial({db,productionDb:env.DB,env,quote,memberRef:r.member_ref,reference:r.trial_reference,consent,notice,nowMs});
   if(!reserved.ok)return deny('reservation_unavailable');
   const issued=await db.prepare("INSERT INTO kin_sandbox_trial_hosted_handoffs (trial_reference,issued_ms) SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM kin_sandbox_trial_cancel_requests WHERE trial_reference=?) ON CONFLICT DO NOTHING").bind(o.reference,nowMs,o.reference).run();
   if(issued?.success!==true||issued.meta?.changes!==1)return deny('handoff_unavailable');
   const base='https://kindelora.pages.dev';
   const fields={merchant_id:env.PAYFAST_SANDBOX_MERCHANT_ID,merchant_key:env.PAYFAST_SANDBOX_MERCHANT_KEY,return_url:base+'/trial-sandbox-qa.html?reference='+o.reference,cancel_url:base+'/trial-sandbox-qa.html?reference='+o.reference,notify_url:base+'/api/payfast/trial-sandbox-itn',m_payment_id:o.reference,amount:'0.00',item_name:'KINDELORA '+o.plan+' trial QA (sandbox only)',subscription_type:'1',billing_date:o.billingDate,recurring_amount:(o.recurringMinor/100).toFixed(2),frequency:o.frequency,cycles:'0'};
   return {ok:true,environment:'sandbox',reference:o.reference,redirect:{action:'https://sandbox.payfast.co.za/eng/process',method:'POST',fields:{...fields,signature:signPayfastForm(fields,env.PAYFAST_SANDBOX_PASSPHRASE)}},grantEntitlement:false};
  }
  if(!['status','cancel'].includes(action)||!ref(reference))return deny('invalid_request',400);
  const r=await db.prepare("SELECT r.* FROM kin_sandbox_trial_reservations r JOIN kin_sandbox_trial_offers o ON o.trial_reference=r.reference WHERE r.reference=? AND o.owner_subject=?").bind(reference,owner).first();
  if(!r||!/^trial-qa-[a-z0-9-]{8,80}$/.test(r.member_ref||''))return deny('reservation_not_found',404);
  if(action==='cancel')await db.prepare("INSERT INTO kin_sandbox_trial_cancel_requests (trial_reference,requested_ms) VALUES (?,?) ON CONFLICT DO NOTHING").bind(reference,nowMs).run();
  const intent=await db.prepare("SELECT requested_ms,confirmed_ms FROM kin_sandbox_trial_cancel_requests WHERE trial_reference=?").bind(reference).first();
  if(action==='cancel'&&!intent)return deny('cancellation_intent_unavailable',503);
  const vault=await db.prepare("SELECT merchant_id,mandate_digest,sealed_token FROM kin_sandbox_trial_token_vault WHERE trial_reference=?").bind(reference).first();
  if(!vault)return {ok:true,environment:'sandbox',reference,providerObserved:false,scheduleVerified:false,cancellationPending:!!intent,cancelled:false,grantEntitlement:false};
  if(vault.merchant_id!==env.PAYFAST_SANDBOX_MERCHANT_ID)return deny('merchant_mismatch');
  const token=await openSandboxToken({sealed:vault.sealed_token,reference,merchant:vault.merchant_id,secret:env.PAYFAST_TRIAL_SANDBOX_VAULT_KEY});
  if(await digest('KIN-sandbox-trial-mandate-v1:'+token)!==vault.mandate_digest)return deny('vault_integrity_failure');
  const api=a=>sandboxSubscriptionRequest({action:a,token,merchantId:vault.merchant_id,passphrase:env.PAYFAST_SANDBOX_PASSPHRASE,nowMs,fetchImpl});
  let p=await api('fetch');
  if(action==='cancel'&&p.ok&&p.cancelled===false){
   // No retries or alternate hosts after an ambiguous cancellation response.
   await api('cancel');
   p=await api('fetch');
  }
  if(!p.ok)return {ok:true,environment:'sandbox',reference,providerObserved:true,providerLookupAvailable:false,scheduleVerified:false,cancellationPending:!!intent,cancelled:false,grantEntitlement:false};
  if(intent&&p.cancelled===true&&intent.confirmed_ms===null)await db.prepare("UPDATE kin_sandbox_trial_cancel_requests SET confirmed_ms=? WHERE trial_reference=? AND confirmed_ms IS NULL").bind(nowMs,reference).run();
  const confirmed=intent?await db.prepare("SELECT confirmed_ms FROM kin_sandbox_trial_cancel_requests WHERE trial_reference=?").bind(reference).first():null;
  const cancelled=p.cancelled===true;
  return {ok:true,environment:'sandbox',reference,providerObserved:true,providerLookupAvailable:true,scheduleVerified:matchSandboxSchedule({provider:p,reservation:r}),cancellationPending:!!intent&&!(cancelled&&int(confirmed?.confirmed_ms)),cancelled:cancelled&&(!intent||int(confirmed?.confirmed_ms)),grantEntitlement:false};
 }catch{return deny('sandbox_operation_unavailable',503);}
}
