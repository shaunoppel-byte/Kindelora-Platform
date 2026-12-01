// Contracted gross recurring revenue, not cash receipts or bank settlement.
export function summarizeContracts(rows){
 if(!Array.isArray(rows)||rows.length>10000)throw Error('Unavailable');
 const seen=new Set();let annualized=0;
 const contracts=rows.map((r,i)=>{
 if(typeof r.subscription_id!=='string'||!r.subscription_id||seen.has(r.subscription_id)||!['monthly','annual'].includes(r.plan_id)||!Number.isSafeInteger(r.expected_zar_minor)||r.expected_zar_minor<=0)throw Error('Invalid contract');
 seen.add(r.subscription_id);
 const amount=r.expected_zar_minor*(r.plan_id==='monthly'?12:1);
 annualized+=amount;
 if(!Number.isSafeInteger(annualized))throw Error('Overflow');
 return {record:i+1,plan:r.plan_id,contract_minor:r.expected_zar_minor,annualized_minor:amount};
 });
 return {currency:'ZAR',annualized_minor:annualized,mrr_minor:Math.round(annualized/12),contracts};
}
export async function readContractedMrr(db,asOf){
 if(!Number.isFinite(Date.parse(asOf)))throw Error('Invalid date');
 const result=await db.prepare(`SELECT s.id AS subscription_id,l.plan_id,l.expected_zar_minor
 FROM plus_subscriptions s JOIN plus_payfast_recurring_links l ON l.subscription_id=s.id AND l.customer_id=s.customer_id
 JOIN plus_orders o ON o.id=l.initial_order_id AND o.customer_id=s.customer_id
 WHERE s.brand='KIN' AND s.status='active' AND s.current_period_end>?
 AND o.brand='KIN' AND o.status='paid' AND o.currency='ZAR'
 AND l.provider_subscription_token IS NOT NULL AND length(trim(l.provider_subscription_token))>0
 ORDER BY s.id LIMIT 10001`).bind(asOf).all();
 if(result.success!==true)throw Error('Unavailable');
 return summarizeContracts(result.results);
}
