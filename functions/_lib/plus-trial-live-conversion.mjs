// Production-only first paid conversion, reusing the existing commercial
// ledger plan. Never initiates a payment. Requires pre-existing exact isolated checkout quote
// binding and independently verified payment time; no synthetic FX/order data.
import {liveTrialEvidenceReady} from './plus-trial-live-evidence.mjs';
import {livePlusActivationStatements} from './plus-live-activation-atomic-plan.js';
import {prepareAtomicInitialPaymentWithRecurringLink} from './payfast-live-recurring-link-atomic-batch.js';
const enc=new TextEncoder(),hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join(''),bytes=h=>Uint8Array.from(h.match(/../g)||[],x=>parseInt(x,16));
const id=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(s);
const int=n=>Number.isSafeInteger(n)&&n>=0;
const deny=reason=>({committed:false,reason,grantEntitlement:false});
async function openMandate(e,secret){
 if(!/^[a-f0-9]{24}:[a-f0-9]{104}$/.test(e.sealed_mandate))throw Error('invalid_vault');
 const [iv,cipher]=e.sealed_mandate.split(':');
 const key=await crypto.subtle.importKey('raw',bytes(secret),'AES-GCM',false,['decrypt']);
 const token=new TextDecoder('utf-8',{fatal:true}).decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(iv),additionalData:enc.encode('KIN-live-trial-v1:'+e.trial_reference+':'+e.merchant_id+':'+e.provider_payment_ref)},key,bytes(cipher)));
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(token)||hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('KIN-live-trial-mandate-v1:'+token))))!==e.mandate_digest)throw Error('invalid_mandate');
 return token;
}
export async function commitVerifiedFirstTrialConversion({env,reference,clock=()=>Date.now()}={}){
 if(!liveTrialEvidenceReady(env)||env.PAYFAST_TRIAL_LIVE_CONVERSION_ENABLED!=='true'||typeof env.DB.batch!=='function'||!/^kin_live_trial_[A-Za-z0-9_-]{1,112}$/.test(reference||''))return deny('conversion_disabled');
 const db=env.DB;
 const read=()=>db.prepare("SELECT c.provider_payment_reference,c.first_paid_ms,c.amount_minor FROM plus_trial_verified_conversions c JOIN plus_trial_live_verified_first_receipts f ON f.trial_reference=c.trial_reference AND f.provider_payment_ref=c.provider_payment_reference AND f.paid_ms=c.first_paid_ms AND f.amount_minor=c.amount_minor JOIN plus_trial_live_order_bindings b ON b.trial_reference=c.trial_reference JOIN plus_orders o ON o.id=b.trial_reference AND o.customer_id=b.customer_id AND o.status='paid' AND o.payment_reference=c.provider_payment_reference AND o.amount_minor=c.amount_minor JOIN plus_payment_reconciliations r ON r.order_id=o.id AND r.payment_reference=c.provider_payment_reference AND r.amount_minor=c.amount_minor JOIN plus_payfast_recurring_links l ON l.initial_order_id=o.id WHERE c.trial_reference=?").bind(reference).first();
 try{
  if(await read())return {committed:true,reason:'already_converted',grantEntitlement:false};
  const r=await db.prepare("SELECT t.plan,t.member_id,t.recurring_minor,t.quote_ref,t.accepted_ms,f.paid_ms,f.verified_ms,e.*,b.customer_id,t.reference AS order_id,b.display_usd_minor,b.fx_source,b.fx_rate_reference,b.quoted_at,b.expires_at,b.accepted_at FROM plus_trial_reservations t JOIN members m ON m.id=t.member_id JOIN plus_trial_live_verified_first_receipts f ON f.trial_reference=t.reference JOIN plus_trial_live_provider_evidence e ON e.provider_payment_ref=f.provider_payment_ref JOIN plus_trial_live_order_bindings b ON b.trial_reference=t.reference JOIN plus_customers c ON c.id=b.customer_id WHERE t.reference=? AND t.status='trialing' AND t.cancel_requested_ms IS NULL AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL AND c.identity_subject=t.member_id AND b.plan_id=t.plan AND b.settlement_zar_minor=t.recurring_minor AND b.fx_source='server_verified' AND b.fx_rate_reference=t.quote_ref AND e.mandate_digest=t.provider_mandate_ref AND NOT EXISTS (SELECT 1 FROM plus_subscriptions s WHERE s.customer_id=b.customer_id AND s.brand='KIN') AND NOT EXISTS (SELECT 1 FROM plus_orders o WHERE o.id=t.reference OR (o.customer_id=b.customer_id AND o.brand='KIN' AND o.status='pending')) AND NOT EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence other WHERE other.trial_reference=t.reference AND (other.mandate_digest<>e.mandate_digest OR other.classification NOT IN ('zero_setup_observed','positive_receipt_observed') OR (other.amount_minor>0 AND other.provider_payment_ref<>e.provider_payment_ref)))").bind(reference).first();
  const now=clock();
  if(!r||r.merchant_id!==env.PAYFAST_LIVE_MERCHANT_ID||!id(r.customer_id)||!id(r.provider_payment_ref)||!id(r.order_id)||!int(r.paid_ms)||!int(r.verified_ms)||!int(now)||r.verified_ms>now)return deny('exact_paid_order_unavailable');
  const token=await openMandate(r,env.PAYFAST_TRIAL_LIVE_VAULT_KEY);
  const payment={environment:'live',paymentStatus:'COMPLETE',verified:true,orderId:r.order_id,customerId:r.customer_id,providerTransactionId:r.provider_payment_ref,amountMinor:r.recurring_minor,plan:r.plan,subscriptionId:'sub_'+crypto.randomUUID().replaceAll('-',''),providerSubscriptionToken:token};
  const paidAt=new Date(r.paid_ms).toISOString(),verifiedAt=new Date(r.verified_ms).toISOString();
  const plan=livePlusActivationStatements({db,verifiedPayment:payment,existingSubscription:null,paidAt});
  const commercial=prepareAtomicInitialPaymentWithRecurringLink({db,preflight:{ready:true,execute:false,grantEntitlement:false,requiresRollbackOnZeroChanges:true,verifiedPayment:payment,existingSubscription:null,plan},verifiedAt});
  if(!commercial.ready||commercial.proposedStatements?.length!==5)return deny('commercial_plan_unavailable');
  // Materialize the exact stored quote and positive paid order only within
  // this transaction. No trial pending order exists before payment.
  const order=db.prepare("INSERT INTO plus_orders(id,customer_id,brand,amount_minor,currency,status,payment_reference) SELECT ?,?,'KIN',?,'ZAR','pending',NULL WHERE NOT EXISTS (SELECT 1 FROM plus_subscriptions s WHERE s.customer_id=? AND s.brand='KIN') AND NOT EXISTS (SELECT 1 FROM plus_orders o WHERE o.customer_id=? AND o.brand='KIN' AND o.status='pending')").bind(reference,r.customer_id,r.recurring_minor,r.customer_id,r.customer_id);
  const quote=db.prepare("INSERT INTO plus_order_quotes(order_id,plan_id,display_usd_minor,settlement_zar_minor,fx_source,fx_rate_reference,quoted_at,expires_at,accepted_at) VALUES (CASE WHEN changes()=1 THEN ? ELSE NULL END,?,?,?,?,?,?,?,?)").bind(reference,r.plan,r.display_usd_minor,r.recurring_minor,r.fx_source,r.fx_rate_reference,r.quoted_at,r.expires_at,r.accepted_at);
  // NOT NULL plus trigger force rollback if any expected ledger statement
  // or concurrent eligibility check fails. No partial payment/membership.
  const final=db.prepare("INSERT INTO plus_trial_verified_conversions (trial_reference,provider_payment_reference,first_paid_ms,amount_minor,verified,verification_method) VALUES (CASE WHEN changes()=1 AND (SELECT COUNT(*) FROM plus_subscriptions WHERE customer_id=? AND brand='KIN')=1 THEN ? ELSE NULL END,?,?,?,1,'payfast_itn_and_server_validation')").bind(r.customer_id,reference,r.provider_payment_ref,r.paid_ms,r.recurring_minor);
  try{await db.batch([order,quote,...commercial.proposedStatements,final]);}catch{/* resolve only through durable linked readback */}
  const saved=await read();
  if(saved?.provider_payment_reference!==r.provider_payment_ref||saved.first_paid_ms!==r.paid_ms||saved.amount_minor!==r.recurring_minor)return deny('conversion_not_committed');
  return {committed:true,reason:'first_payment_and_membership_committed',grantEntitlement:false};
 }catch{return deny('conversion_unavailable');}
}
