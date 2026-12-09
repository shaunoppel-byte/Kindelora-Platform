// Read-only evidence: distinct external verified members with a current paid-through
// subscription linked to a positive, server-validated PayFast initial receipt.
// Known QA prefixes excluded; independent customer identity still needs owner review.
export async function countFirstCustomerCandidates(db,owner,asOf){
 if(typeof owner!=='string'||!owner||!Number.isFinite(Date.parse(asOf)))throw Error('Invalid input');
 const result=await db.prepare(`SELECT COUNT(DISTINCT m.id) AS count
 FROM members m JOIN plus_customers c ON c.identity_subject=m.id
 JOIN plus_subscriptions s ON s.customer_id=c.id AND s.brand='KIN'
 JOIN plus_payfast_recurring_links l ON l.subscription_id=s.id AND l.customer_id=c.id
 JOIN plus_orders o ON o.id=l.initial_order_id AND o.customer_id=c.id
 JOIN plus_payment_reconciliations r ON r.order_id=o.id
 WHERE m.id<>? AND m.id NOT GLOB 'wellbeing-prod-qa-*' AND m.id NOT GLOB 'trial-qa-*'
 AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL
 AND s.status IN ('active','cancelled') AND s.current_period_end>?
 AND o.brand='KIN' AND o.status='paid' AND o.currency='ZAR' AND o.amount_minor>0
 AND r.currency='ZAR' AND r.amount_minor=o.amount_minor AND r.payment_reference=o.payment_reference
 AND r.verification_method='payfast_itn_and_server_validation'
 AND EXISTS(SELECT 1 FROM plus_payment_events e WHERE e.order_id=o.id AND e.provider='PayFast' AND e.provider_event_reference=r.payment_reference AND e.event_type='COMPLETE')`).bind(owner,asOf).all();
 if(result.success!==true||!Array.isArray(result.results)||result.results.length!==1||!Number.isSafeInteger(result.results[0].count)||result.results[0].count<0)throw Error('Unavailable');
 return result.results[0].count;
}
