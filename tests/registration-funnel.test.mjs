import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {registrationFunnel,summarizeRegistrationFunnel} from '../functions/_lib/registration-funnel.mjs';
import {parseFunnel} from '../assets/js/finance-customer-funnel.mjs';
import {onRequestGet,onRequest} from '../functions/api/member/executive-registration-funnel.js';
import {scenarios,shadowQuery,AS_OF,OWNER} from './fixtures/registration-funnel-cte.mjs';
const now='2026-12-16T07:30:00.000Z',owner='owner';
const evidence=d=>({ok:true,brand:'KIN',source:'verified_registration_receipt_cohort',manual_customer_classification_required:true,...d});
function fixture(){
 const sql=new DatabaseSync(':memory:');
 for(const path of ['0001_member_identity.sql','0001_plus_persistence.sql','0006_plus_order_quotes.sql','20261123_plus_payfast_recurring_linkage.sql'])sql.exec(readFileSync(new URL('../migrations/'+path,import.meta.url),'utf8'));
 const put=(q,...args)=>sql.prepare(q).run(...args);
 const member=(id,created,verified)=>put('INSERT INTO members(id,email_normalized,password_salt,password_hash,created_at,email_verified_at) VALUES(?,?,?,?,?,?)',id,id+'@example.invalid','x','x',created,verified);
 const order=(id,account,at,receipt,{status='paid',complete=true,amount=899,ref=id}={})=>{
   put('INSERT OR IGNORE INTO plus_customers(id,identity_subject) VALUES(?,?)','c'+account,account);
   put("INSERT INTO plus_orders(id,customer_id,brand,amount_minor,currency,status,payment_reference,created_at) VALUES(?,?,'KIN',?,'ZAR',?,?,?)",id,'c'+account,amount,status,ref,at);
   put("INSERT INTO plus_order_quotes VALUES(?,'monthly',899,?,'server_verified',?,?,?,?)",id,amount,'quote-'+id,at,'2027-01-01T00:00:00.000Z',at);
   if(receipt){
    put("INSERT INTO plus_subscriptions(id,customer_id,brand,status,current_period_end) VALUES(?,?,'KIN','active','2027-01-01T00:00:00.000Z')",'s'+id,'c'+account);
    put("INSERT INTO plus_payfast_recurring_links(initial_order_id,subscription_id,customer_id,plan_id,expected_zar_minor) VALUES(?,?,?,'monthly',?)",id,'s'+id,'c'+account,amount);
    put("INSERT INTO plus_payment_reconciliations VALUES(?,?,?,'payfast_itn_and_server_validation',?,'ZAR')",id,ref,receipt,amount);
    if(complete)put("INSERT INTO plus_payment_events(id,order_id,provider,provider_event_reference,event_type,verified_at) VALUES(?,?,'PayFast',?,'COMPLETE',?)",'e'+id,id,ref,receipt);
   }
 };
 const db={prepare(q){return {bind(...args){return {async all(){return {success:true,results:sql.prepare(q).all(...args)}}}}}}};
 return {sql,db,member,order};
}
const created='2026-11-29 07:30:00',ver='2026-11-29T08:00:00.000Z',quote='2026-11-29T09:00:00.000Z',paid='2026-11-30T09:00:00.000Z';
test('same-account matured cohort excludes owner QA old accounts, dedupes orders, rejects unverified and late paid evidence',async()=>{
 const f=fixture();
 for(const id of ['a','b','c','d','e','f',owner,'trial-qa-1','wellbeing-prod-qa-1'])f.member(id,created,id==='f'?null:ver);
 f.member('old','2026-11-01 00:00:00','2026-11-01T08:00:00.000Z');
 f.member('new','2026-12-15T00:00:00.000Z','2026-12-15T01:00:00.000Z');
 f.order('a1','a',quote,paid);f.order('a2','a',quote,paid);
 f.order('b1','b',quote,paid,{complete:false});
 f.order('c1','c',quote,'2026-12-13T07:30:00.000Z'); // exactly 14 days: excluded
 f.order('d1','d',quote,paid,{status:'refunded'});
 f.order('e1','e',quote,null,{status:'pending'});
 f.order('owner1',owner,quote,paid);
 f.order('new1','new','2026-12-15T02:00:00.000Z','2026-12-15T03:00:00.000Z');
 const d=await registrationFunnel(f.db,owner,now);
 assert.deepEqual(d.counts,{registered:7,verified:6,prepared:6,paid:2,matured:6,matured_verified:5,matured_prepared:5,matured_paid:1});
 assert.deepEqual(d.rates,{verified:83.33,prepared:83.33,paid:16.67});
 assert.equal(parseFunnel(evidence(d)).rates.paid,16.67);
 assert.ok(!JSON.stringify(d).includes('@example.invalid'));
 f.sql.close();
});
test('empty verified cohort is zero counts and null rates, not zero conversion',async()=>{
 const f=fixture();const r=await registrationFunnel(f.db,owner,now);
 assert.equal(r.counts.registered,0);assert.equal(r.rates.paid,null);assert.equal(parseFunnel(evidence(r)).rates.paid,null);
 f.sql.close();
});
test('malformed timestamps and impossible nested counts fail closed',async()=>{
 const f=fixture();f.member('bad','invalid',null);await assert.rejects(registrationFunnel(f.db,owner,now));f.sql.close();
 assert.throws(()=>summarizeRegistrationFunnel({registered:1,verified:0,prepared:1,paid:1,matured:1,matured_verified:0,matured_prepared:0,matured_paid:0}));
});
test('client rejects mismatch, unsupported source, malformed or stale shape',async()=>{
 const f=fixture();const d=evidence(await registrationFunnel(f.db,owner,now));f.sql.close();
 assert.throws(()=>parseFunnel({...d,brand:'VEL'}));assert.throws(()=>parseFunnel({...d,source:'server_requests'}));
 assert.throws(()=>parseFunnel({...d,rates:{...d.rates,paid:0}}));assert.throws(()=>parseFunnel({...d,from:now}));
});
test('owner-only gate, no source access for guest or non-owner, invalid scope and method denied',async()=>{
 const env={MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'x'.repeat(32),FINANCE_OWNER_MEMBER_ID:owner,DB:{prepare(q){assert.match(q,/member_sessions/);return {bind(){return {first:async()=>({id:'external'})}}}}}};
 const url='https://kindelora.pages.dev/api/member/executive-registration-funnel';
 assert.equal((await onRequestGet({request:new Request(url),env})).status,401);
 const req=new Request(url,{headers:{cookie:'kindelora_session='+'a'.repeat(64)}});
 assert.equal((await onRequestGet({request:req,env})).status,403);
 env.DB.prepare=q=>{assert.match(q,/member_sessions/);return {bind(){return {first:async()=>({id:owner})}}}};
 assert.equal((await onRequestGet({request:req,env})).status,503);
 assert.equal((await onRequestGet({request:new Request(url+'?brand=VEL',{headers:{cookie:'kindelora_session='+'a'.repeat(64)}}),env})).status,400);
 assert.equal(onRequest().status,405);
});
test('acquisition and trial source contracts do not mix requests, visits, page views or incompatible denominators',async()=>{
 const {parseAcquisition,parseTrials}=await import('../assets/js/finance-customer-funnel.mjs');
 const t={ok:true,brand:'KIN',period:'month',from:'2026-12-01T00:00:00.000Z',asOf:now};
 assert.deepEqual(parseAcquisition({...t,source:'cloudflare_web_analytics',visits:7,pageviews:18},'rum'),{visits:7,pageviews:18});
 assert.throws(()=>parseAcquisition({...t,source:'server_requests',visits:77210,pageviews:77210},'rum'));
 assert.throws(()=>parseAcquisition({...t,source:'cloudflare_web_analytics',visits:0,pageviews:0},'rum'));
 const preview={...t,source:'cloudflare_analytics_engine',scope:'public-introduction-consented-only',observedRecordsOnly:true,visits:null,estimatedPageviews:4,observedFrom:'2026-12-15T00:00:00.000Z',partialCoverage:true};
 assert.equal(parseAcquisition(preview,'marketing').estimatedPageviews,4);
 assert.throws(()=>parseAcquisition({...preview,visits:4},'marketing'));
 const trial={ok:true,brand:'KIN',source:'verified_trial_ledger',observation_days:7,asOf:now,total:{opted_in:5,started:4,matured:2,matured_converted:1,conversion_percent:50}};
 assert.equal(parseTrials(trial).rate,50);
 assert.throws(()=>parseTrials({...trial,total:{...trial.total,conversion_percent:25}}));
});
test('authenticated owner with verified flag receives only aggregate evidence from real fixture SQL',async()=>{
 const f=fixture();
 const env={MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'x'.repeat(32),FINANCE_OWNER_MEMBER_ID:owner,FINANCE_KIN_REGISTRATION_COHORT_VERIFIED:'true',DB:{prepare(q){if(q.includes('member_sessions'))return {bind(){return {first:async()=>({id:owner})}}};return f.db.prepare(q);}}};
 // Use fixture dates relative to the actual clock via the pure SQL contract above; here assert route shape only.
 const r=await onRequestGet({request:new Request('https://kindelora.pages.dev/api/member/executive-registration-funnel',{headers:{cookie:'kindelora_session='+'a'.repeat(64)}}),env});
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
 const data=await r.json();assert.equal(data.source,'verified_registration_receipt_cohort');assert.equal(data.brand,'KIN');assert.ok(!JSON.stringify(data).includes('external'));assert.doesNotThrow(()=>parseFunnel(data));f.sql.close();
});

test('representative synthetic cohort: 10,000 retained accounts, 1,000 paid records and older history',async(t)=>{
 const f=fixture();try{
  f.sql.exec('BEGIN');
  for(let i=0;i<10000;i++){
   const id='synthetic-'+i;
   f.member(id,created,i<8000?ver:null);
   if(i<1000)f.order('synthetic-order-'+i,id,quote,paid);
  }
  for(let i=0;i<5000;i++)f.member('historical-'+i,'2026-10-01 00:00:00',null);
  f.member(owner,created,ver);f.member('trial-qa-synthetic',created,ver);
  f.sql.exec('COMMIT');
  // Capture the actual candidate SQL; compare against the prior inlined
  // evidence form using this exact schema and the same synthetic rows.
  let sql,params;
  const capture={prepare(q){sql=q;return {bind(...args){params=args;return {all:async()=>({success:true,results:f.sql.prepare(q).all(...args)})};}};}};
  const d=await registrationFunnel(capture,owner,now);
  assert.deepEqual(d.counts,{registered:10000,verified:8000,prepared:1000,paid:1000,matured:10000,matured_verified:8000,matured_prepared:1000,matured_paid:1000});
  assert.deepEqual(d.rates,{verified:80,prepared:10,paid:10});
  assert.match(sql,/evidence AS MATERIALIZED/);
  const before=sql.replace('evidence AS MATERIALIZED (','evidence AS (').replace('SELECT v.mature,v.is_verified,','SELECT v.id,v.mature,v.is_verified,');
  const plan=q=>f.sql.prepare('EXPLAIN QUERY PLAN '+q).all(...params).map(r=>r.detail);
  const baselinePlan=plan(before),candidatePlan=plan(sql);
  const correlated=p=>p.filter(x=>x.includes('CORRELATED SCALAR SUBQUERY')).length;
  assert.ok(candidatePlan.includes('MATERIALIZE evidence'));
  assert.equal(correlated(candidatePlan),2);
  assert.equal(correlated(baselinePlan),4);
  const a=f.sql.prepare(before),b=f.sql.prepare(sql);
  const times={prior:[],candidate:[]};
  for(let i=0;i<5;i++){
   const run=(statement,label)=>{const t=performance.now();const row=statement.get(...params);times[label].push(performance.now()-t);return row;};
   // Alternate order to reduce warm-cache bias; runtime is diagnostic only.
   const [first,second]=i%2===0?[run(a,'prior'),run(b,'candidate')]:[run(b,'candidate'),run(a,'prior')];
   assert.deepEqual(first,second);
  }
  const median=arr=>Math.round(arr.slice().sort((a,b)=>a-b)[2]*100)/100;
  t.diagnostic('Local SQLite median query ms (5 interleaved runs): '+JSON.stringify({prior:median(times.prior),candidate:median(times.candidate),priorPlan:baselinePlan.length,candidatePlan:candidatePlan.length}));
  // Never silently truncate an over-cap population or report it as zero.
  f.member('over-cap',created,ver);
  await assert.rejects(registrationFunnel(f.db,owner,now),/invalid cohort/);
 }finally{f.sql.close();}
});

test('missing commercial schema fails closed and never converts a provider failure into zero',async()=>{
 const f=fixture();try{
  f.member('synthetic-account',created,ver);
  f.sql.exec('DROP TABLE plus_payment_reconciliations');
  await assert.rejects(registrationFunnel(f.db,owner,now));
  const env={MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'x'.repeat(32),FINANCE_OWNER_MEMBER_ID:owner,FINANCE_KIN_REGISTRATION_COHORT_VERIFIED:'true',DB:{prepare(q){if(q.includes('member_sessions'))return {bind(){return {first:async()=>({id:owner})}}};return f.db.prepare(q);}}};
  const r=await onRequestGet({request:new Request('https://kindelora.pages.dev/api/member/executive-registration-funnel',{headers:{cookie:'kindelora_session='+'a'.repeat(64)}}),env});
  assert.equal(r.status,503);assert.deepEqual(await r.json(),{ok:false,error:'registration_funnel_unavailable'});assert.equal(r.headers.get('cache-control'),'no-store');
 }finally{f.sql.close();}
});

// Staging-source acceptance rehearsal; no remote DB or payments.
{
// Offline only: existing repository migrations + synthetic rows in memory.
// Never opens a Cloudflare connection, file database, or payment endpoint.
const baseline = ['0001_member_identity.sql','0001_plus_persistence.sql'];
const additions = ['0006_plus_order_quotes.sql','20261123_plus_payfast_recurring_linkage.sql'];
const expectedTables = [
 'plus_order_quotes','plus_payfast_recurring_links','plus_payfast_renewal_events','plus_payment_reconciliations',
].sort();
const expectedIndexes = ['idx_plus_order_quotes_expiry','idx_plus_payfast_recurring_customer','idx_plus_payfast_renewals_subscription'].sort();
const asOf = '2026-12-16T07:30:00.000Z', created = '2026-11-29T07:30:00.000Z';
const verified = '2026-11-29T08:00:00.000Z', quote = '2026-11-29T09:00:00.000Z', receipt = '2026-11-30T09:00:00.000Z';
const apply = (sql, names) => names.forEach(n => sql.exec(readFileSync(new URL('../migrations/'+n,import.meta.url),'utf8')));
const schema = (sql,type) => sql.prepare('SELECT name, sql FROM sqlite_master WHERE type=? AND sql IS NOT NULL ORDER BY name').all(type);
const addedNames = (before, after) => after.filter(x=>!before.some(y=>y.name===x.name)).map(x=>x.name).sort();
const syntheticRows = sql=>['members','plus_customers','plus_orders','plus_payment_events','plus_subscriptions'].map(name=>[name,sql.prepare('SELECT * FROM '+name+' ORDER BY id').all()]);
const adapter = sql=>({prepare(q){return {bind(...args){return {async all(){return {success:true,results:sql.prepare(q).all(...args)};}};}};}});
const put = (sql,q,...args)=>sql.prepare(q).run(...args);

function fixture(){
 const sql = new DatabaseSync(':memory:');
 apply(sql,baseline);
 put(sql,'INSERT INTO members(id,email_normalized,password_salt,password_hash,created_at,email_verified_at) VALUES(?,?,?,?,?,?)','synthetic-member','synthetic@example.invalid','fixture','fixture',created,verified);
 put(sql,'INSERT INTO plus_customers(id,identity_subject) VALUES(?,?)','synthetic-customer','synthetic-member');
 put(sql,"INSERT INTO plus_orders(id,customer_id,brand,amount_minor,currency,status,created_at) VALUES(?,?,'KIN',899,'ZAR','pending',?)",'synthetic-order','synthetic-customer',quote);
 return sql;
}

test('exact additive migrations preserve all pre-existing schema and synthetic rows; rerun is idempotent',()=>{
 const sql=fixture();try{
  const beforeTables=schema(sql,'table'),beforeIndexes=schema(sql,'index'),beforeRows=syntheticRows(sql);
  apply(sql,additions);
  const afterTables=schema(sql,'table'),afterIndexes=schema(sql,'index');
  assert.deepEqual(addedNames(beforeTables,afterTables),expectedTables);
  assert.deepEqual(addedNames(beforeIndexes,afterIndexes),expectedIndexes);
  for(const row of beforeTables)assert.deepEqual(afterTables.find(x=>x.name===row.name),row);
  for(const row of beforeIndexes)assert.deepEqual(afterIndexes.find(x=>x.name===row.name),row);
  assert.deepEqual(syntheticRows(sql),beforeRows);
  for(const name of expectedTables)assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM '+name).get().n,0);
  apply(sql,additions);
  assert.deepEqual(schema(sql,'table'),afterTables);
  assert.deepEqual(schema(sql,'index'),afterIndexes);
  assert.deepEqual(syntheticRows(sql),beforeRows);
  assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{sql.close();}
});

test('same staging-shaped incomplete database fails closed, then exact source query works after migration',async()=>{
 const sql=fixture();try{
  await assert.rejects(registrationFunnel(adapter(sql),'synthetic-owner',asOf),/no such table/);
  apply(sql,additions);
  const empty=await registrationFunnel(adapter(sql),'synthetic-owner',asOf);
  assert.deepEqual(empty.counts,{registered:1,verified:1,prepared:0,paid:0,matured:1,matured_verified:1,matured_prepared:0,matured_paid:0});
  // Only synthetic local fixture evidence, not real PayFast or account state.
  put(sql,"INSERT INTO plus_order_quotes VALUES(?,'monthly',899,899,'server_verified',?,?,?,?)",'synthetic-order','synthetic-quote',quote,'2027-01-01T00:00:00.000Z',quote);
  const prepared=await registrationFunnel(adapter(sql),'synthetic-owner',asOf);
  assert.equal(prepared.counts.prepared,1);
  assert.equal(prepared.counts.paid,0);
  put(sql,"UPDATE plus_orders SET status='paid',payment_reference=? WHERE id=?",'synthetic-receipt','synthetic-order');
  put(sql,"INSERT INTO plus_subscriptions(id,customer_id,brand,status,current_period_end) VALUES(?,?,'KIN','active',?)",'synthetic-sub','synthetic-customer','2027-01-01T00:00:00.000Z');
  put(sql,"INSERT INTO plus_payfast_recurring_links(initial_order_id,subscription_id,customer_id,plan_id,expected_zar_minor) VALUES(?,?,?,'monthly',899)",'synthetic-order','synthetic-sub','synthetic-customer');
  put(sql,"INSERT INTO plus_payment_reconciliations VALUES(?,?,?,'payfast_itn_and_server_validation',899,'ZAR')",'synthetic-order','synthetic-receipt',receipt);
  assert.equal((await registrationFunnel(adapter(sql),'synthetic-owner',asOf)).counts.paid,0);
  put(sql,"INSERT INTO plus_payment_events(id,order_id,provider,provider_event_reference,event_type,verified_at) VALUES(?,?,'PayFast',?,'COMPLETE',?)",'synthetic-event','synthetic-order','synthetic-receipt',receipt);
  const result=await registrationFunnel(adapter(sql),'synthetic-owner',asOf);
  assert.deepEqual(result.counts,{registered:1,verified:1,prepared:1,paid:1,matured:1,matured_verified:1,matured_prepared:1,matured_paid:1});
  assert.equal(result.rates.paid,100);
  assert.ok(!JSON.stringify(result).includes('synthetic-'));
 }finally{sql.close();}
});

test('new tables retain foreign-key and receipt uniqueness checks',()=>{
 const sql=fixture();try{
  apply(sql,additions);
  assert.throws(()=>put(sql,"INSERT INTO plus_payment_reconciliations VALUES(?,?,?,'payfast_itn_and_server_validation',899,'ZAR')",'not-an-order','receipt',receipt),/FOREIGN KEY/);
  put(sql,"INSERT INTO plus_payment_reconciliations VALUES(?,?,?,'payfast_itn_and_server_validation',899,'ZAR')",'synthetic-order','receipt',receipt);
  put(sql,"INSERT INTO plus_orders(id,customer_id,brand,amount_minor,currency,status,created_at) VALUES(?,?,'KIN',899,'ZAR','pending',?)",'synthetic-order-two','synthetic-customer',quote);
  assert.throws(()=>put(sql,"INSERT INTO plus_payment_reconciliations VALUES(?,?,?,'payfast_itn_and_server_validation',899,'ZAR')",'synthetic-order-two','receipt',receipt),/UNIQUE/);
  assert.deepEqual(sql.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{sql.close();}
});
}

// Read-only CTE provider-compatible cases: no persistent database or fixture rows.
for(const scenario of scenarios())test('CTE '+scenario.name,async()=>{
 // Intentionally no physical tables. A successful result proves all
 // inputs are shadowed. Bytecode rejects any persistent table read/write.
 const sql=new DatabaseSync(':memory:');
 try{
  let seen, bindings, got;
  const adapter={prepare(q){seen=shadowQuery(q,scenario.fixture);return {bind(...params){bindings=params;return {async all(){
    const plan=sql.prepare('EXPLAIN '+seen).all(...params);
    assert.ok(!plan.some(r=>['OpenRead','OpenWrite','VOpen','VUpdate','ReopenIdx'].includes(r.opcode)), 'unexpected persistent-table access');
    got={...sql.prepare(seen).get(...params)};
    assert.deepEqual(got,scenario.expected);
    return {success:true,results:[got]};
  }};}};}};
  if(scenario.expected.invalid)await assert.rejects(registrationFunnel(adapter,OWNER,AS_OF),/cohort unavailable/);
  else{
   const output=await registrationFunnel(adapter,OWNER,AS_OF);
   assert.equal(output.counts.paid,scenario.expected.paid);
   assert.equal(output.rates.paid,scenario.expected.matured?Math.round(scenario.expected.matured_paid/scenario.expected.matured*10000)/100:null);
   assert.ok(!JSON.stringify(output).includes(OWNER));
  }
  assert.ok(seen&&bindings.length===3&&got);
  assert.deepEqual(sql.prepare("SELECT name FROM sqlite_master").all(),[]);
 }finally{sql.close();}
});
test('guard rejects incomplete fixtures, mutations and qualified physical access',()=>{
 const fixture=scenarios()[0].fixture;
 assert.throws(()=>shadowQuery('WITH bounds AS (SELECT 1) SELECT * FROM main.members',fixture));
 assert.throws(()=>shadowQuery('WITH bounds AS (SELECT 1) DELETE FROM members',fixture));
 assert.throws(()=>shadowQuery('WITH bounds AS (SELECT 1) SELECT * FROM members',{}));
});
