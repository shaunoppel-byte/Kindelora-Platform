// Customer live trial checkout candidate. Disabled until independent release
// gates, native D1, real provider acceptance and zero-cost capacity are verified.
// Never changes the existing immediate checkout route.
import {issueTrustedSandboxFxQuote} from './payfast-sandbox-trusted-fx.js';
import {ensurePlusCustomerForVerifiedMember} from './plus-verified-member-customer.js';
import {verifyPlusEntitlement} from './plus-entitlement.js';
import {verifyLivePlusD1Schema} from './payfast-live-d1-schema-preflight.js';
import {liveTrialReconciliationReady} from './plus-trial-live-reconciliation.mjs';
import {signPayfastForm} from './payfast-form-signature.mjs';
import {TERMS_VERSION,TRIAL_MS} from '../../group-subscription-trial.mjs';
const DAY=86400000,OFFSET=7200000,ORIGIN='https://kindelora.pages.dev';
const enc=new TextEncoder(),hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join(''),random=()=>hex(crypto.getRandomValues(new Uint8Array(24)));
const digest=async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))));
const int=n=>Number.isSafeInteger(n)&&n>=0,ref=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(s);
const trialRef=s=>typeof s==='string'&&/^kin_live_trial_[a-f0-9]{48}$/.test(s);
const mail=s=>typeof s==='string'&&s.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const sender=s=>typeof s==='string'&&s.length<=320&&!/[\r\n]/.test(s)&&(mail(s)||/^[^<>]+ <[^<>]+>$/.test(s)&&mail(s.slice(s.lastIndexOf('<')+1,-1)));
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
const deny=(reason,status=409)=>({ok:false,reason,status,environment:'live',grantEntitlement:false});
const ok=data=>({ok:true,environment:'live',grantEntitlement:false,...data});
const subject=o=>'KINDELORA PLUS — '+o.plan+' trial agreement';
const publicOffer=o=>({quoteRef:o.quote_ref,reference:o.trial_reference,plan:o.plan,initialMinor:0,recurringMinor:o.zar_minor,usdMinor:o.usd_minor,currency:'ZAR',trialDays:7,billingDate:o.billing_date,earliestChargeMs:o.earliest_charge_ms,expiresAtMs:o.expires_ms,termsVersion:o.terms_version});
const dailyLimit=env=>Number(env.PAYFAST_TRIAL_LIVE_NOTICE_DAILY_LIMIT);
export function liveTrialCheckoutReady(env){
 return liveTrialReconciliationReady(env)&&typeof env.DB.batch==='function'&&
 ['KINDELORA_LIVE_TRIAL_CHECKOUT_RELEASE_APPROVED','KINDELORA_LIVE_TRIAL_ACCESS_RELEASE_APPROVED','PAYFAST_TRIAL_LIVE_CONVERSION_ENABLED','PAYFAST_TRIAL_LIVE_PAYMENT_HISTORY_ENABLED','PAYFAST_TRIAL_LIVE_NATIVE_D1_VERIFIED','PAYFAST_TRIAL_LIVE_PROVIDER_E2E_VERIFIED','PAYFAST_TRIAL_LIVE_RENEWAL_ROUTING_VERIFIED','PAYFAST_TRIAL_LIVE_PRICE_APPROVED','PAYFAST_TRIAL_LIVE_FREE_CAPACITY_VERIFIED','PAYFAST_TRIAL_LIVE_PERIODIC_RECONCILIATION_VERIFIED','PAYFAST_TRIAL_LIVE_CUSTOMER_MANAGEMENT_VERIFIED','PAYFAST_TRIAL_LIVE_IMMEDIATE_CHECKOUT_GUARD_VERIFIED'].every(k=>env[k]==='true')&&env.PAYFAST_TRIAL_LIVE_HISTORY_TIMEZONE_VERIFIED==='Africa/Johannesburg'&&env.MEMBER_AUTH_ENABLED==='true'&&typeof env.MEMBER_AUTH_PEPPER==='string'&&env.MEMBER_AUTH_PEPPER.length>=32&&/^\d{8}$/.test(env.PAYFAST_LIVE_MERCHANT_ID||'')&&typeof env.PAYFAST_LIVE_MERCHANT_KEY==='string'&&env.PAYFAST_LIVE_MERCHANT_KEY.length>=8&&typeof env.RESEND_API_KEY==='string'&&env.RESEND_API_KEY.startsWith('re_')&&sender(env.REGISTRATION_FROM_EMAIL)&&int(dailyLimit(env))&&dailyLimit(env)>0&&dailyLimit(env)<=50;
}
const recipientFor=(email,env)=>digest('KIN-live-notice-v1:'+email+':'+env.MEMBER_AUTH_PEPPER);
const proofPayload=(o,recipient)=>enc.encode(JSON.stringify(['KIN-live-email-receipt-v1',o.member_id,recipient,o.quote_ref,o.trial_reference,o.plan,o.usd_minor,o.zar_minor,o.billing_date,o.expires_ms,o.terms_version]));
const proofKey=env=>crypto.subtle.importKey('raw',enc.encode(env.MEMBER_AUTH_PEPPER),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
const signReceipt=async(o,r,env)=>hex(new Uint8Array(await crypto.subtle.sign('HMAC',await proofKey(env),proofPayload(o,r))));
const checkReceipt=async(proof,o,r,env)=>typeof proof==='string'&&/^[a-f0-9]{64}$/.test(proof)&&crypto.subtle.verify('HMAC',await proofKey(env),Uint8Array.from(proof.match(/../g),x=>parseInt(x,16)),proofPayload(o,r));
async function eligible(db,user,clock){
 const member=await db.prepare("SELECT id,email_normalized FROM members WHERE id=? AND disabled_at IS NULL AND email_verified_at IS NOT NULL").bind(user.id).first();
 if(member?.id!==user.id||member.email_normalized!==user.email_normalized)return false;
 const e=await verifyPlusEntitlement({db,verifiedIdentitySubject:user.id,now:new Date(clock()).toISOString()});
 if(e.entitled||e.reason!=='not_entitled')return false;
 const conflict=await db.prepare("SELECT (EXISTS(SELECT 1 FROM plus_trial_reservations WHERE member_id=? AND brand='KIN') OR EXISTS(SELECT 1 FROM plus_customers c JOIN plus_subscriptions s ON s.customer_id=c.id WHERE c.identity_subject=? AND s.brand='KIN') OR EXISTS(SELECT 1 FROM plus_customers c JOIN plus_orders p ON p.customer_id=c.id WHERE c.identity_subject=? AND p.brand='KIN' AND p.status='pending')) AS blocked").bind(user.id,user.id,user.id).first();
 return conflict?.blocked===0;
}
async function verifyTrialCheckoutSchema(db){
  const schema=await verifyLivePlusD1Schema({db,requireRecurring:true});
  if(!schema.ready)return false;
  // Explicit provisioning flag is not a substitute for checking the bound
  // database. In particular do not issue a form if the parallel-order guard
  // or atomic activation/conversion constraints are missing.
  const required=['plus_trial_live_handoff_exact','plus_trial_prevent_parallel_immediate_order','plus_trial_live_notice_immutable','plus_trial_live_order_binding_exact','plus_trial_live_activation_commit','plus_trial_live_cancelled_requires_confirmation','plus_trial_live_first_receipt_exact','plus_trial_live_conversion_commercial_guard'];
  const installed=await db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND name IN ("+required.map(()=>'?').join(',')+")").bind(...required).all();
  return installed?.success===true&&Array.isArray(installed.results)&&required.every(n=>installed.results.some(x=>x.name===n));
}
export async function canOfferLiveTrial({env,user,clock=()=>Date.now()}={}){
 if(!liveTrialCheckoutReady(env)||!ref(user?.id)||/^(trial-qa-|wellbeing-prod-qa-)/.test(user.id)||!mail(user.email_normalized))return false;
 try{return await verifyTrialCheckoutSchema(env.DB)&&await eligible(env.DB,user,clock);}catch{return false;}
}
async function notice({db,env,o,user,action,explicit,proof,clock,fetchImpl}){
 const now=clock(),email=user.email_normalized,recipient=await recipientFor(email,env);
 if(explicit!==true||!int(now)||now<o.issued_ms||now>=o.expires_ms)return deny('quote_expired_or_consent_missing');
 const read=()=>db.prepare("SELECT * FROM plus_trial_live_notices WHERE quote_ref=?").bind(o.quote_ref).first();
 let n=await read();
 const matches=r=>r&&r.recipient_digest===recipient&&int(r.accepted_ms)&&r.accepted_ms>=o.issued_ms&&r.accepted_ms<=now;
 const response=r=>ok({noticeAccepted:uuid(r.provider_id),noticeDelivered:int(r.delivered_ms),receiptRecoveryAvailable:uuid(r.provider_id)&&!int(r.delivered_ms)});
 if(action==='notice'){
  if(n)return matches(n)?response(n):deny('notice_identity_mismatch');
  const inserted=await db.prepare("INSERT INTO plus_trial_live_notices (quote_ref,recipient_digest,accepted_ms) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM plus_trial_live_notices WHERE accepted_ms>?)<? AND (SELECT COUNT(*) FROM plus_trial_live_notices n JOIN plus_trial_live_offers q ON q.quote_ref=n.quote_ref WHERE q.member_id=? AND n.accepted_ms>?)<2 ON CONFLICT DO NOTHING").bind(o.quote_ref,recipient,now,now-DAY,dailyLimit(env),user.id,now-DAY).run();
  if(inserted?.success!==true||inserted.meta?.changes!==1)return deny('notice_limit_or_reserved');
  const link=ORIGIN+'/trial-checkout.html?reference='+o.trial_reference+'#receipt='+await signReceipt(o,recipient,env);
  const amount=(o.zar_minor/100).toFixed(2),period=o.plan==='monthly'?'month':'year';
  const text='KINDELORA PLUS — Your agreement\nR0.00 initial subscription fee. Card authorisation required. After seven full days of verified trial access, your recurring subscription is ZAR '+amount+' per '+period+'. The first charge is scheduled on or after '+o.billing_date+' (South African time). Your exact seven-day trial begins only after verified setup; access may end before the scheduled billing date. Cancel before billing to avoid charges. Terms version: '+TERMS_VERSION+'.\nResume checkout or manage your trial: '+link+'\nIf you do not complete card authorisation, no trial membership is activated.';
  const html='<html lang="en"><body style="margin:0;background:#f4edf1;color:#281730;font-family:Arial,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff9f5;border:1px solid #d5c1ce;border-radius:20px"><tr><td style="padding:28px;background:#321a3c;color:#f9e4b7"><div style="font-size:12px;letter-spacing:3px">✦ KINDELORA PLUS</div><h1 style="font:normal 32px Georgia,serif">Seven days. Just for you.</h1></td></tr><tr><td style="padding:25px;line-height:1.6"><p>Your membership agreement</p><p><strong>Today: ZAR 0.00</strong> subscription fee. Card authorisation required.</p><p><strong>ZAR '+amount+' / '+period+'</strong> after seven full days of verified trial access. First billing on or after '+o.billing_date+' (SAST). Access may end before the scheduled billing date.</p><p>Cancel before billing to avoid charges. Terms version: '+TERMS_VERSION+'.</p><p><a style="display:inline-block;background:#e8c995;color:#281730;border-radius:8px;padding:14px 20px;font-weight:bold;text-decoration:none" href="'+link+'">Resume or manage your trial →</a></p><p>Without completed card authorisation, no trial membership is activated.</p></td></tr></table></td></tr></table></body></html>';
  const sent=await fetchImpl('https://api.resend.com/emails',{method:'POST',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'kin-live-trial/'+o.quote_ref},body:JSON.stringify({from:env.REGISTRATION_FROM_EMAIL,to:[email],subject:subject(o),text,html})});
  if(!sent.ok||sent.status!==200)return deny('notice_send_unconfirmed',503);
  const d=await sent.json();if(!uuid(d.id))return deny('notice_send_unconfirmed',503);
  await db.prepare("UPDATE plus_trial_live_notices SET provider_id=? WHERE quote_ref=? AND provider_id IS NULL").bind(d.id,o.quote_ref).run();
  n=await read();if(!matches(n)||n.provider_id!==d.id)return deny('notice_persistence_failed',503);
  return response(n);
 }
 if(!matches(n)||!uuid(n.provider_id))return deny('notice_not_confirmed');
 if(int(n.delivered_ms))return n.delivered_ms<=now?response(n):deny('notice_timing_invalid');
 if(action==='start')return deny('verified_notice_required');
 let method;
 if(action==='confirm-receipt'){
  if(!await checkReceipt(proof,o,recipient,env))return deny('receipt_confirmation_invalid');
  method='authenticated_email_receipt';
 }else if(action==='verify-notice'){
  const key=env.PAYFAST_TRIAL_NOTICE_LOOKUP_API_KEY??env.RESEND_API_KEY;
  if(typeof key!=='string'||!key.startsWith('re_'))return deny('notice_lookup_unavailable',503);
  const check=await fetchImpl('https://api.resend.com/emails/'+n.provider_id,{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+key,Accept:'application/json'}});
  if(!check.ok||check.status!==200)return deny('notice_lookup_unavailable',503);
  const d=await check.json();
  if(d.id!==n.provider_id||d.subject!==subject(o)||!Array.isArray(d.to)||d.to.length!==1||typeof d.to[0]!=='string'||d.to[0].toLowerCase()!==email)return deny('notice_identity_mismatch');
  if(d.last_event!=='delivered')return response(n);
  method='provider_delivery_lookup';
 }else return deny('invalid_action',400);
 const verified=clock();
 if(!int(verified)||verified<now||verified>=o.expires_ms||o.earliest_charge_ms-verified<TRIAL_MS)return deny('notice_timing_invalid');
 await db.prepare("UPDATE plus_trial_live_notices SET delivered_ms=?,verification_method=? WHERE quote_ref=? AND provider_id=? AND delivered_ms IS NULL").bind(verified,method,o.quote_ref,n.provider_id).run();
 n=await read();if(!n||n.recipient_digest!==recipient||!int(n.delivered_ms)||n.delivered_ms>verified)return deny('notice_persistence_failed',503);
 return response(n);
}
export async function executeLiveTrialCheckout({env,user,action,plan,quoteRef,reference,explicit,termsVersion,proof,clock=()=>Date.now(),fetchImpl=fetch}={}){
 if(!liveTrialCheckoutReady(env)||!ref(user?.id)||/^(trial-qa-|wellbeing-prod-qa-)/.test(user.id)||!mail(user.email_normalized)||user.email_normalized!==user.email_normalized.trim().toLowerCase())return deny('trial_checkout_unavailable',503);
 const db=env.DB;
 try{
  if(!await verifyTrialCheckoutSchema(db))return deny('trial_schema_unavailable',503);
  if(action==='resume'){
   if(!trialRef(reference))return deny('invalid_request',400);
   const o=await db.prepare("SELECT o.*,t.status AS reservation_status FROM plus_trial_live_offers o LEFT JOIN plus_trial_reservations t ON t.reference=o.trial_reference WHERE o.trial_reference=? AND o.member_id=?").bind(reference,user.id).first();
   if(!o)return deny('trial_not_found',404);
   if(o.reservation_status)return ok({stage:'management',reference,reservationStatus:o.reservation_status});
   if(clock()>=o.expires_ms)return ok({stage:'expired',reference});
   return ok({stage:'review',offer:publicOffer(o)});
  }
  if(!await eligible(db,user,clock))return deny('trial_not_eligible');
  if(action==='quote'){
   const now=clock();if(!int(now)||!['monthly','annual'].includes(plan))return deny('invalid_plan',400);
   const q='live_trial_fx_'+random(),r='kin_live_trial_'+random();
   const fx=await issueTrustedSandboxFxQuote({plan,nowMs:now,reference:q,fxEndpoint:env.PAYFAST_LIVE_FX_ENDPOINT??'https://api.frankfurter.dev/v1/latest?base=USD&symbols=ZAR',fetchImpl});
   if(!fx.ok||fx.quote.zarMinor<500||clock()>=fx.quote.expiresAtMs)return deny('quote_unavailable',503);
   const x=fx.quote,bill=Math.ceil((x.expiresAtMs+TRIAL_MS+OFFSET)/DAY)*DAY-OFFSET,date=new Date(bill+OFFSET).toISOString().slice(0,10);
   const created=await db.prepare("INSERT INTO plus_trial_live_offers (quote_ref,trial_reference,member_id,plan,usd_minor,zar_minor,issued_ms,expires_ms,earliest_charge_ms,billing_date,terms_version) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM plus_trial_live_offers WHERE member_id=? AND issued_ms>?)<6").bind(q,r,user.id,plan,x.usdMinor,x.zarMinor,x.issuedAtMs,x.expiresAtMs,bill,date,TERMS_VERSION,user.id,now-3600000).run();
   if(created?.success!==true||created.meta?.changes!==1)return deny('quote_limit_or_unavailable');
   return ok({offer:publicOffer({quote_ref:q,trial_reference:r,plan,usd_minor:x.usdMinor,zar_minor:x.zarMinor,billing_date:date,earliest_charge_ms:bill,expires_ms:x.expiresAtMs,terms_version:TERMS_VERSION})});
  }
  if(!['notice','verify-notice','confirm-receipt','start'].includes(action)||!ref(quoteRef)||explicit!==true||termsVersion!==TERMS_VERSION)return deny('invalid_consent',400);
  const o=await db.prepare("SELECT * FROM plus_trial_live_offers WHERE quote_ref=? AND member_id=?").bind(quoteRef,user.id).first(),now=clock();
  if(!o||o.terms_version!==termsVersion||!int(now)||now<o.issued_ms||now>=o.expires_ms)return deny('quote_expired_or_changed');
  const delivery=await notice({db,env,o,user,action,explicit,proof,clock,fetchImpl});
  if(!delivery.ok||action!=='start')return delivery;
  if(!delivery.noticeDelivered)return deny('verified_notice_required');
  const n=await db.prepare("SELECT accepted_ms,delivered_ms,provider_id,recipient_digest FROM plus_trial_live_notices WHERE quote_ref=?").bind(o.quote_ref).first();
  const mapping=await ensurePlusCustomerForVerifiedMember({db,verifiedMemberId:user.id,customerId:'cus_'+random()});
  if(!mapping.mapped||!n||n.recipient_digest!==await recipientFor(user.email_normalized,env))return deny('reservation_unavailable',503);
  const issued=clock();
  if(!int(issued)||issued<n.delivered_ms||issued>=o.expires_ms)return deny('quote_expired_or_changed');
  const iso=n=>new Date(n).toISOString();
  // One transaction: reservation, immutable FX binding and one-time handoff.
  // Never recreate or reissue a form after an ambiguous response.
  try{
   const stored=await db.batch([
    db.prepare("INSERT INTO plus_trial_reservations (member_id,reference,quote_ref,plan,currency,recurring_minor,terms_version,accepted_ms,notice_ms,billing_date,earliest_charge_ms) SELECT ?,?,?,?,'ZAR',?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM members WHERE id=? AND email_normalized=? AND disabled_at IS NULL AND email_verified_at IS NOT NULL)").bind(user.id,o.trial_reference,o.quote_ref,o.plan,o.zar_minor,o.terms_version,n.accepted_ms,n.delivered_ms,o.billing_date,o.earliest_charge_ms,user.id,user.email_normalized),
    db.prepare("INSERT INTO plus_trial_live_order_bindings (trial_reference,customer_id,plan_id,display_usd_minor,settlement_zar_minor,fx_source,fx_rate_reference,quoted_at,expires_at,accepted_at) VALUES (?,?,?,?,?,'server_verified',?,?,?,?)").bind(o.trial_reference,mapping.customerId,o.plan,o.usd_minor,o.zar_minor,o.quote_ref,iso(o.issued_ms),iso(o.expires_ms),iso(n.accepted_ms)),
    db.prepare("INSERT INTO plus_trial_live_handoffs (trial_reference,issued_ms) VALUES (?,?)").bind(o.trial_reference,issued)
   ]);
   if(!Array.isArray(stored)||stored.length!==3||stored.some(x=>x?.success!==true||x.meta?.changes!==1))return deny('handoff_unconfirmed',503);
  }catch{return deny('handoff_unavailable',409);}
  if(clock()>=o.expires_ms)return deny('handoff_expired');
  const fields={merchant_id:env.PAYFAST_LIVE_MERCHANT_ID,merchant_key:env.PAYFAST_LIVE_MERCHANT_KEY,return_url:ORIGIN+'/trial-checkout.html?reference='+o.trial_reference,cancel_url:ORIGIN+'/trial-checkout.html?reference='+o.trial_reference,notify_url:ORIGIN+'/api/payfast/trial-live-itn',m_payment_id:o.trial_reference,amount:'0.00',item_name:'KINDELORA PLUS '+o.plan+' trial',subscription_type:'1',billing_date:o.billing_date,recurring_amount:(o.zar_minor/100).toFixed(2),frequency:o.plan==='monthly'?'3':'6',cycles:'0'};
  return ok({reference:o.trial_reference,redirect:{action:'https://www.payfast.co.za/eng/process',method:'POST',fields:{...fields,signature:signPayfastForm(fields,env.PAYFAST_LIVE_PASSPHRASE)}}});
 }catch{return deny('trial_checkout_unavailable',503);}
}
