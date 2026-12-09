// Read-only rolling seven-day immediate-checkout order cohort. No tracking or identifiers returned.
export const checkoutKeys=['prepared','customers','pending_open','pending_elapsed','verified_paid','paid_unverified','failed_cancelled','refunded'];
export async function checkoutEvidence(db,owner,asOf){
 if(typeof owner!=='string'||!owner||typeof asOf!=='string'||!Number.isFinite(Date.parse(asOf)))throw Error('Invalid inputs');
 const from=new Date(Date.parse(asOf)-7*86400000).toISOString();
 const result=await db.prepare(`WITH cohort AS (
 SELECT o.status,c.identity_subject,q.expires_at,
 EXISTS(SELECT 1 FROM plus_payment_reconciliations r WHERE r.order_id=o.id
 AND r.currency='ZAR' AND r.amount_minor=o.amount_minor AND r.payment_reference=o.payment_reference
 AND r.verification_method='payfast_itn_and_server_validation'
 AND EXISTS(SELECT 1 FROM plus_payment_events e WHERE e.order_id=o.id AND e.provider='PayFast'
 AND e.provider_event_reference=r.payment_reference AND e.event_type='COMPLETE')) AS verified
 FROM plus_orders o JOIN plus_order_quotes q ON q.order_id=o.id
 JOIN plus_customers c ON c.id=o.customer_id JOIN members m ON m.id=c.identity_subject
 WHERE o.brand='KIN' AND o.currency='ZAR' AND o.amount_minor>0 AND o.amount_minor=q.settlement_zar_minor
 AND q.fx_source='server_verified' AND length(o.id)=68 AND substr(o.id,1,4)='kin_' AND substr(o.id,5) NOT GLOB '*[^a-f0-9]*'
 AND m.id<>? AND m.id NOT GLOB 'wellbeing-prod-qa-*' AND m.id NOT GLOB 'trial-qa-*'
 AND m.email_verified_at IS NOT NULL AND q.accepted_at>=? AND q.accepted_at<=?
 ) SELECT COUNT(*) AS prepared,COUNT(DISTINCT identity_subject) AS customers,
 COALESCE(SUM(CASE WHEN status='pending' AND expires_at>? THEN 1 ELSE 0 END),0) AS pending_open,
 COALESCE(SUM(CASE WHEN status='pending' AND expires_at<=? THEN 1 ELSE 0 END),0) AS pending_elapsed,
 COALESCE(SUM(CASE WHEN status='paid' AND verified=1 THEN 1 ELSE 0 END),0) AS verified_paid,
 COALESCE(SUM(CASE WHEN status='paid' AND verified=0 THEN 1 ELSE 0 END),0) AS paid_unverified,
 COALESCE(SUM(CASE WHEN status IN ('failed','cancelled') THEN 1 ELSE 0 END),0) AS failed_cancelled,
 COALESCE(SUM(CASE WHEN status='refunded' THEN 1 ELSE 0 END),0) AS refunded FROM cohort`).bind(owner,from,asOf,asOf,asOf).all();
 const row=result.results?.[0];
 if(result.success!==true||result.results?.length!==1||!row||checkoutKeys.some(k=>!Number.isSafeInteger(row[k])||row[k]<0)||row.customers>row.prepared||checkoutKeys.slice(2).reduce((a,k)=>a+row[k],0)!==row.prepared)throw Error('Unavailable');
 return {from,asOf,counts:Object.fromEntries(checkoutKeys.map(k=>[k,row[k]]))};
}
