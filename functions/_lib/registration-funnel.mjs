// Read-only retained-account cohort. No tracking, raw identity or contact data returned.
// The same registered account must produce all evidence. A verified receipt is not bank settlement.
export const COHORT_DAYS=30, OBSERVATION_DAYS=14, MAX_ACCOUNTS=10000;
const day=86400000;
const keys=['registered','verified','prepared','paid','matured','matured_verified','matured_prepared','matured_paid'];
const valid=n=>Number.isSafeInteger(n)&&n>=0;
export const percent=(n,d)=>d===0?null:Math.round(n/d*10000)/100;
export function validateFunnelCounts(c){
 if(!c||!keys.every(k=>valid(c[k]))||c.registered>MAX_ACCOUNTS||c.verified>c.registered||c.prepared>c.verified||c.paid>c.prepared||c.matured>c.registered||c.matured_verified>Math.min(c.matured,c.verified)||c.matured_prepared>Math.min(c.matured_verified,c.prepared)||c.matured_paid>Math.min(c.matured_prepared,c.paid))throw Error('invalid cohort');
 for(const [a,b] of [['verified','matured_verified'],['prepared','matured_prepared'],['paid','matured_paid']])if(c[a]-c[b]>c.registered-c.matured)throw Error('invalid cohort maturity');
 return Object.fromEntries(keys.map(k=>[k,c[k]]));
}
export function summarizeRegistrationFunnel(row){const counts=validateFunnelCounts(row);return {counts,rates:{verified:percent(counts.matured_verified,counts.matured),prepared:percent(counts.matured_prepared,counts.matured),paid:percent(counts.matured_paid,counts.matured)}};}
export async function registrationFunnel(db,owner,asOf){
 if(typeof owner!=='string'||!owner||typeof asOf!=='string'||!Number.isFinite(Date.parse(asOf))||new Date(asOf).toISOString()!==asOf)throw Error('invalid inputs');
 const from=new Date(Date.parse(asOf)-COHORT_DAYS*day).toISOString();
 const result=await db.prepare(`
 WITH bounds AS (SELECT julianday(?) AS now,julianday(?) AS start),
 raw AS (
   SELECT m.id,julianday(m.created_at) AS registered_at,julianday(m.email_verified_at) AS verified_at,
   m.email_verified_at AS verification_raw
   FROM members m WHERE m.id<>? AND m.id NOT GLOB 'wellbeing-prod-qa-*' AND m.id NOT GLOB 'trial-qa-*'
 ),
 cohort AS (
   SELECT id,registered_at,verified_at,verification_raw,MIN(registered_at+14,now) AS cutoff,
   (registered_at+14<=now) AS mature FROM raw,bounds
   WHERE registered_at>=start AND registered_at<now LIMIT 10001
 ),
 verified AS (
   SELECT *,CASE WHEN verified_at>=registered_at AND verified_at<cutoff THEN 1 ELSE 0 END AS is_verified
   FROM cohort
 ),
 evidence AS MATERIALIZED (
   SELECT v.mature,v.is_verified,
   EXISTS(SELECT 1 FROM plus_customers c JOIN plus_orders o ON o.customer_id=c.id JOIN plus_order_quotes q ON q.order_id=o.id
     WHERE c.identity_subject=v.id AND v.is_verified=1 AND o.brand='KIN' AND o.currency='ZAR' AND o.amount_minor>0
     AND q.fx_source='server_verified' AND q.settlement_zar_minor=o.amount_minor
     AND julianday(q.accepted_at)>=v.verified_at AND julianday(q.accepted_at)<v.cutoff) AS is_prepared,
   EXISTS(SELECT 1 FROM plus_customers c JOIN plus_orders o ON o.customer_id=c.id JOIN plus_order_quotes q ON q.order_id=o.id
     JOIN plus_payment_reconciliations r ON r.order_id=o.id
     JOIN plus_payfast_recurring_links l ON l.initial_order_id=o.id AND l.customer_id=c.id
     JOIN plus_subscriptions s ON s.id=l.subscription_id AND s.customer_id=c.id AND s.brand='KIN'
     WHERE c.identity_subject=v.id AND v.is_verified=1 AND o.brand='KIN' AND o.status='paid' AND o.currency='ZAR' AND o.amount_minor>0
     AND q.fx_source='server_verified' AND q.settlement_zar_minor=o.amount_minor AND q.plan_id=l.plan_id AND l.expected_zar_minor=o.amount_minor
     AND julianday(q.accepted_at)>=v.verified_at AND julianday(q.accepted_at)<v.cutoff
     AND r.verification_method='payfast_itn_and_server_validation' AND r.currency='ZAR'
     AND r.amount_minor=o.amount_minor AND r.payment_reference=o.payment_reference
     AND julianday(r.verified_at)>=julianday(q.accepted_at) AND julianday(r.verified_at)<v.cutoff
     AND EXISTS(SELECT 1 FROM plus_payment_events e WHERE e.order_id=o.id AND e.provider='PayFast'
       AND e.provider_event_reference=r.payment_reference AND e.event_type='COMPLETE'
       AND julianday(e.verified_at)>=julianday(q.accepted_at) AND julianday(e.verified_at)<v.cutoff)) AS is_paid
   FROM verified v
 )
 SELECT COUNT(*) AS registered,COALESCE(SUM(is_verified),0) AS verified,
 COALESCE(SUM(is_prepared),0) AS prepared,COALESCE(SUM(is_paid),0) AS paid,
 COALESCE(SUM(mature),0) AS matured,COALESCE(SUM(mature*is_verified),0) AS matured_verified,
 COALESCE(SUM(mature*is_prepared),0) AS matured_prepared,COALESCE(SUM(mature*is_paid),0) AS matured_paid,
 (SELECT COUNT(*) FROM raw,bounds WHERE registered_at IS NULL OR registered_at>now OR
 (verification_raw IS NOT NULL AND (verified_at IS NULL OR verified_at<registered_at OR verified_at>now))) AS invalid
 FROM evidence`).bind(asOf,from,owner).all();
 if(result?.success!==true||result.results?.length!==1||result.results[0].invalid!==0)throw Error('cohort unavailable');
 return {from,asOf,cohort_days:COHORT_DAYS,observation_days:OBSERVATION_DAYS,...summarizeRegistrationFunnel(result.results[0])};
}
