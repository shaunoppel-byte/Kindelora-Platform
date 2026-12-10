// Candidate server-only, read-only founder notification source and formatter.
// Never import from browser code or use an untrusted request body as evidence.
// No payment writes, no entitlement changes, no email transport or live route.
const DAY=86400000;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=0&&x<=8640000000000000;
const amount=x=>Number.isSafeInteger(x)&&x>=500&&x<=100000000;
const plan=x=>x==='monthly'||x==='annual';
const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const paidSql=
"SELECT o.id AS source_id,m.id AS member_id,q.plan_id AS plan,r.amount_minor,r.verified_at AS occurred_at,s.status AS membership_status FROM plus_payment_reconciliations r JOIN plus_orders o ON o.id=r.order_id JOIN plus_order_quotes q ON q.order_id=o.id JOIN plus_customers c ON c.id=o.customer_id JOIN members m ON m.id=c.identity_subject JOIN plus_payfast_recurring_links l ON l.initial_order_id=o.id AND l.customer_id=o.customer_id AND l.plan_id=q.plan_id AND l.expected_zar_minor=r.amount_minor JOIN plus_subscriptions s ON s.id=l.subscription_id AND s.customer_id=o.customer_id WHERE o.brand='KIN' AND s.brand='KIN' AND o.status='paid' AND o.currency='ZAR' AND r.currency='ZAR' AND r.amount_minor=o.amount_minor AND q.settlement_zar_minor=o.amount_minor AND q.fx_source='server_verified' AND r.payment_reference=o.payment_reference AND r.verification_method='payfast_itn_and_server_validation' AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL AND m.id<>? AND m.id NOT GLOB 'wellbeing-prod-qa-*' AND m.id NOT GLOB 'trial-qa-*' AND s.status IN ('active','cancelled') AND s.current_period_end>? AND EXISTS(SELECT 1 FROM plus_payment_events e WHERE e.order_id=o.id AND e.provider='PayFast' AND e.provider_event_reference=r.payment_reference AND e.event_type='COMPLETE') AND r.verified_at>=? AND r.verified_at<? ";
const initialSql=paidSql+"AND o.id GLOB 'kin_*' AND o.id NOT GLOB 'kin_live_trial_*' ORDER BY r.verified_at,o.id LIMIT 501";
const conversionSql=paidSql+"AND o.id GLOB 'kin_live_trial_*' AND EXISTS(SELECT 1 FROM plus_trial_verified_conversions v JOIN plus_trial_live_verified_first_receipts f ON f.trial_reference=v.trial_reference AND f.provider_payment_ref=v.provider_payment_reference AND f.paid_ms=v.first_paid_ms AND f.amount_minor=v.amount_minor JOIN plus_trial_reservations t ON t.reference=v.trial_reference AND t.member_id=m.id AND t.brand='KIN' WHERE v.trial_reference=o.id AND v.provider_payment_reference=r.payment_reference AND v.amount_minor=r.amount_minor AND v.verified=1) ORDER BY r.verified_at,o.id LIMIT 501";
const trialSql="SELECT t.reference AS source_id,m.id AS member_id,t.plan,t.recurring_minor AS amount_minor,t.status AS trial_status,t.trial_start_ms,t.trial_end_ms,a.next_charge_ms FROM plus_trial_reservations t JOIN members m ON m.id=t.member_id JOIN plus_trial_live_verified_activation a ON a.trial_reference=t.reference JOIN plus_trial_live_provider_evidence e ON e.provider_payment_ref=a.provider_payment_ref AND e.trial_reference=t.reference AND e.mandate_digest=a.mandate_digest WHERE t.brand='KIN' AND t.reference GLOB 'kin_live_trial_*' AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL AND m.id<>? AND m.id NOT GLOB 'wellbeing-prod-qa-*' AND m.id NOT GLOB 'trial-qa-*' AND e.amount_minor=0 AND e.classification='zero_setup_observed' AND e.verification_method='payfast_live_itn_and_server_validation' AND a.verification_method='payfast_live_itn_and_independent_schedule' AND a.setup_verified_ms=t.trial_start_ms AND a.mandate_digest=t.provider_mandate_ref AND t.trial_end_ms=t.trial_start_ms+604800000 AND a.next_charge_ms>=t.earliest_charge_ms AND t.trial_start_ms>=? AND t.trial_start_ms<? ORDER BY t.trial_start_ms,t.reference LIMIT 501";
export const sourceQueries=Object.freeze({initial:initialSql,conversion:conversionSql,trial:trialSql});
export function normalizeFounderAlert(row,source,{sinceMs,untilMs,ownerMemberId,excludedMemberIds}={}){
 if(!row||!id(ownerMemberId)||!Array.isArray(excludedMemberIds)||excludedMemberIds.some(x=>!id(x))||!ms(sinceMs)||!ms(untilMs)||sinceMs>=untilMs||!id(row.source_id)||!id(row.member_id)||!plan(row.plan)||!amount(row.amount_minor))throw Error('invalid_alert_evidence');
 if(row.member_id===ownerMemberId||excludedMemberIds.includes(row.member_id)||/^(trial-qa-|wellbeing-prod-qa-|qa-|sandbox-|test-)/i.test(row.member_id))return null;
 const trial=source==='trial';
 if(!trial&&source!=='initial'&&source!=='conversion')throw Error('invalid_alert_source');
 if(trial||source==='conversion'){
  if(!/^kin_live_trial_[A-Za-z0-9_-]+$/.test(row.source_id))throw Error('invalid_trial_origin');
 }else if(!/^kin_[A-Za-z0-9_-]+$/.test(row.source_id)||row.source_id.startsWith('kin_live_trial_'))throw Error('invalid_paid_origin');
 const occurredMs=trial?row.trial_start_ms:date(row.occurred_at)?Date.parse(row.occurred_at):NaN;
 if(!ms(occurredMs)||occurredMs<sinceMs||occurredMs>=untilMs)throw Error('invalid_event_time');
 const common={eventKey:(trial?'trial:':'paid:')+row.source_id,type:trial?'trial':'paid',source,plan:row.plan,amountMinor:row.amount_minor,occurredMs};
 if(trial){
  if(!ms(row.trial_end_ms)||row.trial_end_ms!==occurredMs+7*DAY||!ms(row.next_charge_ms)||row.next_charge_ms<row.trial_end_ms||!['trialing','cancel_pending','cancelled','expired'].includes(row.trial_status))throw Error('invalid_verified_trial');
  return {...common,trialEndMs:row.trial_end_ms,billingMs:row.next_charge_ms,trialStatus:row.trial_status};
 }
 if(!['active','cancelled'].includes(row.membership_status))throw Error('membership_not_verified');
 return {...common,membershipStatus:row.membership_status};
}
export async function collectFounderAlerts(db,{sinceMs,untilMs,ownerMemberId,excludedMemberIds}={}){
 if(!db||typeof db.prepare!=='function'||!id(ownerMemberId)||!Array.isArray(excludedMemberIds)||excludedMemberIds.some(x=>!id(x))||!ms(sinceMs)||!ms(untilMs)||sinceMs>=untilMs||untilMs-sinceMs>31*DAY)throw Error('invalid_alert_scan');
 const context={sinceMs,untilMs,ownerMemberId,excludedMemberIds};
 const since=new Date(sinceMs).toISOString(),until=new Date(untilMs).toISOString();
 const sources=await Promise.all(Object.entries(sourceQueries).map(async([source,sql])=>{
  try{
   const args=source==='trial'?[ownerMemberId,sinceMs,untilMs]:[ownerMemberId,until,since,until];
   const r=await db.prepare(sql).bind(...args).all();
   if(r.success!==true||!Array.isArray(r.results)||r.results.length>500)throw Error('incomplete_source');
   const events=r.results.map(row=>normalizeFounderAlert(row,source,context)).filter(Boolean);
   if(new Set(events.map(e=>e.eventKey)).size!==events.length)throw Error('duplicate_source_event');
   return {source,available:true,events};
  }catch{return {source,available:false,events:[]};}
 }));
 // Missing source/schema is not a verified zero. Caller must preserve watermark
 // for any unavailable source; no automated historical backfill.
 return {sources,complete:sources.every(s=>s.available)};
}
function sast(n){
 if(!ms(n)||n>8640000000000000-7200000)throw Error('invalid_timestamp');
 return new Date(n+7200000).toISOString().slice(0,16).replace('T',' ')+' SAST';
}
const money=n=>'ZAR '+(n/100).toFixed(2);
export function formatFounderAlert(event){
 if(!event||!plan(event.plan)||!amount(event.amountMinor)||!ms(event.occurredMs))throw Error('invalid_notification');
 const interval=event.plan==='monthly'?'Monthly':'Annual';
 if(event.type==='paid'&&['initial','conversion'].includes(event.source)&&['active','cancelled'].includes(event.membershipStatus)){
  return {subject:'KINDELORA — New Paid PLUS Subscriber!',text:[
   event.source==='conversion'?'A seven-day trial has converted to a verified paid PLUS membership.':'A customer has completed a verified paid PLUS subscription.',
   'Plan: '+interval,'Verified gross payment: '+money(event.amountMinor),'Payment verified: '+sast(event.occurredMs),
   'Membership: '+(event.membershipStatus==='active'?'Active':'Cancelled; paid access period remains valid'),
   'Gross provider receipt, not net bank settlement. No customer personal or payment credentials included.'
  ].join('\n')};
 }
 if(event.type==='trial'&&event.source==='trial'&&ms(event.trialEndMs)&&event.trialEndMs===event.occurredMs+7*DAY&&ms(event.billingMs)&&event.billingMs>=event.trialEndMs&&['trialing','cancel_pending','cancelled','expired'].includes(event.trialStatus)){
  return {subject:'KINDELORA — New 7-Day Trial Subscriber!',text:[
   'A customer has activated a verified seven-day PLUS trial.','Plan: '+interval,
   'Trial started: '+sast(event.occurredMs),'Trial ends: '+sast(event.trialEndMs),'Current recorded status: '+event.trialStatus.replaceAll('_',' '),
   'Verified first scheduled billing time: '+sast(event.billingMs),'Potential recurring payment: '+money(event.amountMinor),
   'No paid revenue is recognised until a positive payment is independently verified. Billing remains subject to cancellation and provider confirmation.'
  ].join('\n')};
 }
 throw Error('invalid_notification');
}
