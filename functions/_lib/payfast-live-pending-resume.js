// Read-only recovery foundation. Does not create orders or authorize payment.
export async function findLivePendingCheckout({db,memberId,nowMs=Date.now()}={}){
 if(!db||!/^[A-Za-z0-9_-]{8,128}$/.test(memberId||'')||!Number.isSafeInteger(nowMs))return {ok:false,reason:'unavailable'};
 try{
 const rows=await db.prepare("SELECT o.id AS reference,o.amount_minor,q.plan_id,q.display_usd_minor,q.settlement_zar_minor,q.expires_at,q.fx_rate_reference FROM plus_orders o JOIN plus_customers c ON c.id=o.customer_id JOIN plus_order_quotes q ON q.order_id=o.id WHERE c.identity_subject=? AND o.brand='KIN' AND o.status='pending' AND o.currency='ZAR' AND o.payment_reference IS NULL AND q.fx_source='server_verified' AND q.expires_at>? LIMIT 2").bind(memberId,new Date(nowMs).toISOString()).all();
 if(rows?.success!==true||!Array.isArray(rows.results))return {ok:false,reason:'unavailable'};
 if(rows.results.length===0)return {ok:false,reason:'no_pending'};
 if(rows.results.length!==1)return {ok:false,reason:'ambiguous_pending'};
 const r=rows.results[0],expiry=Date.parse(r.expires_at);
 if(!['monthly','annual'].includes(r.plan_id)||r.display_usd_minor!==(r.plan_id==='monthly'?899:8999)||!Number.isSafeInteger(r.amount_minor)||r.amount_minor<500||r.amount_minor!==r.settlement_zar_minor||!Number.isFinite(expiry)||expiry<=nowMs||expiry-nowMs>600000||!/^[A-Za-z0-9_-]{8,128}$/.test(r.reference||''))return {ok:false,reason:'invalid_pending'};
 return {ok:true,order:{environment:'live',status:'pending',memberId,reference:r.reference,plan:r.plan_id,usdMinor:r.display_usd_minor,zarMinor:r.amount_minor,settlementCurrency:'ZAR',quoteExpiresAtMs:expiry}};
 }catch{return {ok:false,reason:'unavailable'}}
}
