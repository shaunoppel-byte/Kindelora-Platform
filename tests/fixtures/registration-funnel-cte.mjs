// Offline / preview-only synthetic fixture construction. No remote client,
// no runtime imports, no credentials, no generated customer identities,
// no persistent writes. The exact query captured from registrationFunnel
// gets only fixed table-name-shadowing CTEs prepended.
export const AS_OF='2026-12-16T07:30:00.000Z';
export const OWNER='synthetic-owner';
const start='2026-11-29T07:30:00.000Z', verified='2026-11-29T08:00:00.000Z';
const quote='2026-11-29T09:00:00.000Z', receipt='2026-11-30T09:00:00.000Z';
const columns={
 members:['id','created_at','email_verified_at'],
 plus_customers:['id','identity_subject'],
 plus_orders:['id','customer_id','brand','amount_minor','currency','status','payment_reference'],
 plus_order_quotes:['order_id','plan_id','fx_source','settlement_zar_minor','accepted_at'],
 plus_payment_reconciliations:['order_id','payment_reference','verified_at','verification_method','amount_minor','currency'],
 plus_payfast_recurring_links:['initial_order_id','subscription_id','customer_id','plan_id','expected_zar_minor'],
 plus_subscriptions:['id','customer_id','brand'],
 plus_payment_events:['order_id','provider','provider_event_reference','event_type','verified_at'],
};
const names=Object.keys(columns);
const countKeys=['registered','verified','prepared','paid','matured','matured_verified','matured_prepared','matured_paid','invalid'];
const counts=(...values)=>Object.fromEntries(countKeys.map((n,i)=>[n,values[i]]));
const empty=()=>Object.fromEntries(names.map(n=>[n,[]]));
const member=(f,id,created=start,emailVerified=verified)=>f.members.push([id,created,emailVerified]);
function order(f,id,subject,o={}){
 const {status='paid',complete=true,at=quote,paidAt=receipt,quoteAmount=899,amount=899,linkPlan='monthly',receiptAmount=amount,eventRef=id,receiptRef=id,source='server_verified',brand='KIN',currency='ZAR',eventAt=paidAt}=o;
 const cust='customer-'+subject,sub='subscription-'+id;
 if(!f.plus_customers.some(r=>r[0]===cust))f.plus_customers.push([cust,subject]);
 f.plus_orders.push([id,cust,brand,amount,currency,status,id]);
 f.plus_order_quotes.push([id,'monthly',source,quoteAmount,at]);
 if(status!=='pending'){
  f.plus_payment_reconciliations.push([id,receiptRef,paidAt,'payfast_itn_and_server_validation',receiptAmount,'ZAR']);
  f.plus_payfast_recurring_links.push([id,sub,cust,linkPlan,amount]);
  f.plus_subscriptions.push([sub,cust,brand]);
  if(complete)f.plus_payment_events.push([id,'PayFast',eventRef,'COMPLETE',eventAt]);
 }
}
export function scenarios(){
 const mixed=empty();
 for(const name of ['a','b','c','d','e','f','g',OWNER,'trial-qa-fixture','wellbeing-prod-qa-fixture'])member(mixed,name,start,name==='d'?null:verified);
 member(mixed,'old','2026-11-15T00:00:00.000Z',null);
 member(mixed,'new','2026-12-15T00:00:00.000Z','2026-12-15T01:00:00.000Z');
 order(mixed,'a1','a');order(mixed,'a2','a');order(mixed,'b1','b',{status:'pending'});order(mixed,'c1','c',{status:'refunded'});order(mixed,'d1','d');order(mixed,'e1','e',{complete:false});order(mixed,'f1','f',{paidAt:'2026-12-13T07:30:00.000Z'});order(mixed,'g1','g',{linkPlan:'annual'});order(mixed,'owner1',OWNER);
 order(mixed,'new1','new',{at:'2026-12-15T02:00:00.000Z',paidAt:'2026-12-15T03:00:00.000Z'});
 const malformed=empty();member(malformed,'bad-date','oops',null);member(malformed,'bad-verification',start,'oops');member(malformed,'future','2026-12-17T00:00:00.000Z',null);
 const boundary=empty();
 member(boundary,'start-inclusive','2026-11-16T07:30:00.000Z','2026-11-16T08:00:00.000Z');
 member(boundary,'before-window','2026-11-16T07:29:59.000Z',null);
 member(boundary,'as-of-exclusive',AS_OF,null);
 member(boundary,'exact-maturity','2026-12-02T07:30:00.000Z',AS_OF);
 member(boundary,'immature','2026-12-02T07:30:01.000Z','2026-12-02T08:00:00.000Z');
 const receiptMismatch=empty();
 for(const name of ['wrong-quote','wrong-receipt','wrong-event','too-early','wrong-source'])member(receiptMismatch,name);
 order(receiptMismatch,'q1','wrong-quote',{quoteAmount:900});
 order(receiptMismatch,'r1','wrong-receipt',{receiptAmount:900});
 order(receiptMismatch,'e1','wrong-event',{eventRef:'different'});
 order(receiptMismatch,'t1','too-early',{eventAt:'2026-11-29T08:30:00.000Z'});
 order(receiptMismatch,'s1','wrong-source',{source:'unverified'});
 const immature=empty();
 member(immature,'new','2026-12-15T00:00:00.000Z','2026-12-15T01:00:00.000Z');
 order(immature,'new1','new',{at:'2026-12-15T02:00:00.000Z',paidAt:'2026-12-15T03:00:00.000Z'});
 return [
  {name:'mixed cohort, duplicate orders, owner/QA exclusions, immature paid',fixture:mixed,expected:counts(8,7,7,2,7,6,6,1,0)},
  {name:'empty population',fixture:empty(),expected:counts(0,0,0,0,0,0,0,0,0)},
  {name:'malformed and future records',fixture:malformed,expected:counts(1,0,0,0,1,0,0,0,3)},
  {name:'inclusive start, exclusive as-of, maturity and verification boundary',fixture:boundary,expected:counts(3,2,0,0,2,1,0,0,0)},
  {name:'quote, receipt, event and source mismatch or premature event',fixture:receiptMismatch,expected:counts(5,5,3,0,5,5,3,0,0)},
  {name:'immature paid only, no matured denominator',fixture:immature,expected:counts(1,1,1,1,0,0,0,0,0)},
 ];
}
function literal(v){
 if(v===null)return 'NULL';
 if(Number.isSafeInteger(v))return String(v);
 if(typeof v==='string'&&v.length<=120)return "'"+v.replaceAll("'","''")+"'";
 throw Error('not a fixed fixture literal');
}
export function shadowQuery(sql,fixture){
 // Exact production SQL begins WITH bounds AS. Fail closed on source drift
 // or source-qualified access to physical tables.
 if(typeof sql!=='string'||!/^\s*WITH bounds AS\s*\(/.test(sql)||sql.includes(';')||/\b(?:main|temp)\s*\./i.test(sql)||/\b(?:INSERT|UPDATE|DELETE|DROP|ALTER|REPLACE|ATTACH|DETACH|PRAGMA|CREATE)\b/i.test(sql))throw Error('unexpected source SQL');
 if(Object.keys(fixture).length!==names.length||!names.every(n=>Array.isArray(fixture[n])))throw Error('incomplete shadow fixture');
 const ctes=names.map(n=>{
  const cols=columns[n],rows=fixture[n];
  if(rows.length>30||rows.some(r=>!Array.isArray(r)||r.length!==cols.length))throw Error('invalid fixture shape');
  const body=rows.length?'VALUES '+rows.map(r=>'('+r.map(literal).join(',')+')').join(','):'SELECT '+cols.map(()=> 'NULL').join(',')+' WHERE 0';
  return n+'('+cols.join(',')+') AS ('+body+')';
 });
 return sql.replace(/^\s*WITH /,'WITH '+ctes.join(',\n')+',\n');
}
