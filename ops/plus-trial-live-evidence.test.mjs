import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {captureLiveTrialEvidence,liveTrialEvidenceReady} from '../functions/_lib/plus-trial-live-evidence.mjs';
import {verifyFirstTrialPayment,parsePayfastHistory} from '../functions/_lib/plus-trial-live-first-receipt.mjs';
import {commitVerifiedFirstTrialConversion} from '../functions/_lib/plus-trial-live-conversion.mjs';
import {reconcileLiveTrial} from '../functions/_lib/plus-trial-live-reconciliation.mjs';
import {cancelLiveTrial} from '../functions/_lib/plus-trial-live-cancellation.mjs';
import {onRequestPost as cancelRoute} from '../functions/api/member/trial-live-cancel.js';
import {activateVerifiedLiveTrial} from '../functions/_lib/plus-trial-live-activation.mjs';
import {readVerifiedLiveTrialAccess} from '../functions/_lib/plus-trial-live-access.mjs';
import {onRequestPost} from '../functions/api/payfast/trial-live-itn.js';
const now=Date.parse('2026-12-06T10:00:00Z'),end=now+604800000,bill=Date.parse('2026-12-13T22:00:00Z'),date='2026-12-14',reference='kin_live_trial_test123',memberId='verified_test_member',merchant='12345678',token='01234567-abcd-1234-abcd-0123456789ab',pass='fixture-passphrase';
function fixture(t,{plan='monthly',amount=15722}={}){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());sql.exec('PRAGMA foreign_keys=ON; CREATE TABLE members(id TEXT PRIMARY KEY,disabled_at TEXT,email_verified_at TEXT);');
 // Representative commercial ledger fixture using the established production
 // column contracts. Native isolated Cloudflare schema/atomicity QA remains separate.
 sql.exec(`
 CREATE TABLE plus_customers(id TEXT PRIMARY KEY,identity_subject TEXT NOT NULL UNIQUE);
 CREATE TABLE plus_orders(id TEXT PRIMARY KEY,customer_id TEXT NOT NULL REFERENCES plus_customers(id),brand TEXT NOT NULL,amount_minor INTEGER NOT NULL,currency TEXT NOT NULL,status TEXT NOT NULL,payment_reference TEXT UNIQUE,updated_at TEXT);
 CREATE TABLE plus_order_quotes(order_id TEXT PRIMARY KEY REFERENCES plus_orders(id),plan_id TEXT NOT NULL,display_usd_minor INTEGER NOT NULL,settlement_zar_minor INTEGER NOT NULL,fx_source TEXT NOT NULL,fx_rate_reference TEXT NOT NULL,quoted_at TEXT NOT NULL,expires_at TEXT NOT NULL,accepted_at TEXT NOT NULL);
 CREATE TABLE plus_payment_events(id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES plus_orders(id),provider TEXT NOT NULL,provider_event_reference TEXT NOT NULL UNIQUE,event_type TEXT NOT NULL,verified_at TEXT NOT NULL);
 CREATE TABLE plus_subscriptions(id TEXT PRIMARY KEY,customer_id TEXT NOT NULL REFERENCES plus_customers(id),brand TEXT NOT NULL,status TEXT NOT NULL,current_period_end TEXT NOT NULL,updated_at TEXT,UNIQUE(customer_id,brand));
 CREATE TABLE plus_payfast_recurring_links(initial_order_id TEXT PRIMARY KEY REFERENCES plus_orders(id),subscription_id TEXT NOT NULL UNIQUE REFERENCES plus_subscriptions(id),customer_id TEXT NOT NULL,plan_id TEXT NOT NULL,expected_zar_minor INTEGER NOT NULL,provider_subscription_token TEXT NOT NULL UNIQUE);
 CREATE TABLE plus_payment_reconciliations(order_id TEXT NOT NULL PRIMARY KEY REFERENCES plus_orders(id),payment_reference TEXT NOT NULL UNIQUE,verified_at TEXT NOT NULL,verification_method TEXT NOT NULL,amount_minor INTEGER NOT NULL,currency TEXT NOT NULL);
 `);
 for(const path of ['plus-trial-schema.sql','plus-trial-live-provider-schema.sql','plus-trial-finance-schema.sql','plus-trial-live-cancellation-schema.sql','plus-trial-live-first-receipt-schema.sql','plus-trial-live-conversion-schema.sql'])sql.exec(readFileSync(new URL('./'+path,import.meta.url),'utf8'));
 sql.prepare('INSERT INTO members VALUES (?,NULL,?)').run(memberId,'2026-12-01');
 sql.prepare("INSERT INTO plus_trial_reservations (member_id,reference,quote_ref,plan,currency,recurring_minor,terms_version,accepted_ms,notice_ms,billing_date,earliest_charge_ms) VALUES (?,?,?,?,'ZAR',?,'oppel-trial-v1-2026-12-06',?,?,?,?)").run(memberId,reference,'quote_fixture_1',plan,amount,now-2000,now-1000,date,bill);
 const db={prepare(text){const q=sql.prepare(text);return {bind(...args){return {async first(){return q.get(...args)??null;},async run(){return {success:true,meta:{changes:Number(q.run(...args).changes)}};}};}};},async batch(statements){sql.exec('BEGIN');try{const out=[];for(const stmt of statements)out.push(await stmt.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const env={DB:db,PAYFAST_SANDBOX_DB:{},PAYFAST_TRIAL_LIVE_ITN_ENABLED:'true',PAYFAST_TRIAL_LIVE_DB_IDENTITY_VERIFIED:'true',PAYFAST_LIVE_ITN_ENABLED:'true',PAYFAST_LIVE_MERCHANT_ID:merchant,PAYFAST_SANDBOX_MERCHANT_ID:'10000000',PAYFAST_LIVE_PASSPHRASE:pass,PAYFAST_LIVE_ALLOWED_CIDRS:'192.0.2.1/32',PAYFAST_TRIAL_LIVE_VAULT_KEY:'ab'.repeat(32),PAYFAST_TRIAL_SANDBOX_VAULT_KEY:'cd'.repeat(32),KINDELORA_LIVE_TRIAL_ACCESS_RELEASE_APPROVED:'true'};
 let providerCalls=0;
 const raw=(fields={})=>{const body=new URLSearchParams({m_payment_id:reference,pf_payment_id:'receipt-1',payment_status:'COMPLETE',amount_gross:'0.00',merchant_id:merchant,token,billing_date:date,...fields}).toString();return body+'&signature='+createHash('md5').update(body+'&passphrase='+pass).digest('hex');};
 const request=new Request('https://kindelora.pages.dev/api/payfast/trial-live-itn',{headers:{'cf-connecting-ip':'192.0.2.1'}});
 const capture=(fields={},extra={})=>captureLiveTrialEvidence({env,request,raw:raw(fields),nowMs:now,fetchImpl:async(url,opt)=>{providerCalls++;assert.equal(url,'https://www.payfast.co.za/eng/query/validate');assert.equal(opt.method,'POST');assert.equal(opt.redirect,'manual');return new Response('VALID');},...extra});
 const access=(at=now,extra={})=>readVerifiedLiveTrialAccess({db,env,verifiedMemberId:memberId,nowMs:at,...extra});
 return {sql,env,capture,access,providerCalls:()=>providerCalls,request};
}
test('real live intake is off by default, denies aliases, sandbox merchant and keys',async t=>{
 const x=fixture(t);
 for(const change of [{PAYFAST_TRIAL_LIVE_ITN_ENABLED:'false'},{PAYFAST_TRIAL_LIVE_DB_IDENTITY_VERIFIED:'false'},{DB:x.env.PAYFAST_SANDBOX_DB},{PAYFAST_LIVE_MERCHANT_ID:'10000000'},{PAYFAST_TRIAL_LIVE_VAULT_KEY:x.env.PAYFAST_TRIAL_SANDBOX_VAULT_KEY}]){
  const env={...x.env,...change};assert.equal(liveTrialEvidenceReady(env),false);assert.equal((await x.capture({}, {env})).ok,false);
 }
 assert.equal(x.providerCalls(),0);assert.equal((await onRequestPost({request:x.request,env:{}})).status,503);
});
test('authenticated zero fee is immutable encrypted evidence, not activation or income',async t=>{
 const x=fixture(t),r=await x.capture();assert.equal(r.ok,true);assert.equal(r.grantEntitlement,false);assert.equal(x.providerCalls(),1);
 const e=x.sql.prepare('SELECT * FROM plus_trial_live_provider_evidence').get();
 assert.equal(e.amount_minor,0);assert.equal(e.classification,'zero_setup_observed');assert.equal(e.sealed_mandate.length,129);assert.equal(JSON.stringify(e).includes(token),false);
 assert.equal((await x.access()).entitled,false);assert.equal(x.sql.prepare('SELECT status FROM plus_trial_reservations').get().status,'reserved');
 assert.equal((await x.capture()).ok,true);assert.equal(x.sql.prepare('SELECT count(*) n FROM plus_trial_live_provider_evidence').get().n,1);
 assert.equal((await x.capture({amount_gross:'157.22'})).reason,'conflicting_payment_reference');
 assert.throws(()=>x.sql.exec("UPDATE plus_trial_live_provider_evidence SET classification='positive_receipt_observed'"));
});
test('source signature merchant and reference rejection before provider validation',async t=>{
 const x=fixture(t);
 assert.equal((await x.capture({merchant_id:'10000000'})).ok,false);
 assert.equal((await x.capture({m_payment_id:'kin_trial_sandbox_test'})).ok,false);
 assert.equal((await x.capture({}, {raw:'bad'})).ok,false);
 assert.equal((await x.capture({}, {request:new Request('https://kindelora.pages.dev',{headers:{'cf-connecting-ip':'192.0.2.2'}})})).ok,false);
 assert.equal(x.providerCalls(),0);
});
test('activation guard requires independent schedule and access expires exactly after seven full days',async t=>{
 const x=fixture(t);await x.capture();
 const e=x.sql.prepare('SELECT * FROM plus_trial_live_provider_evidence').get();
 const activate=()=>x.sql.prepare("UPDATE plus_trial_reservations SET status='trialing',provider_mandate_ref=?,trial_start_ms=?,trial_end_ms=? WHERE reference=?").run(e.mandate_digest,now,end,reference);
 assert.throws(activate);
 const evidence=x.sql.prepare("INSERT INTO plus_trial_live_verified_activation VALUES (?,?,?,?,?,?,'payfast_live_itn_and_independent_schedule')");
 assert.throws(()=>evidence.run(reference,e.provider_payment_ref,e.mandate_digest,now,end,now));
 // Test-only independently verified schedule fixture, not real provider proof.
 evidence.run(reference,e.provider_payment_ref,e.mandate_digest,now,bill,now);
 assert.equal(x.sql.prepare('SELECT status FROM plus_trial_reservations').get().status,'trialing');
 assert.equal((await x.access(now)).entitled,true);assert.equal((await x.access(end-1)).entitled,true);assert.equal((await x.access(end)).entitled,false);
 assert.equal((await x.access(now,{env:{...x.env,KINDELORA_LIVE_TRIAL_ACCESS_RELEASE_APPROVED:'false'}})).entitled,false);
 x.sql.prepare("UPDATE plus_trial_reservations SET status='cancel_pending',cancel_requested_ms=? WHERE reference=?").run(now+100,reference);
 assert.equal((await x.access(now+100)).entitled,false);
});
test('late setup, early receipt and conflicting mandates retained but never allow activation',async t=>{
 const x=fixture(t);
 assert.equal((await x.capture({}, {nowMs:bill-1000})).ok,true);
 assert.equal((await x.capture({pf_payment_id:'early-positive',amount_gross:'157.22'})).ok,true);
 assert.equal((await x.capture({pf_payment_id:'another-mandate',token:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'})).ok,true);
 const rows=x.sql.prepare('SELECT classification FROM plus_trial_live_provider_evidence ORDER BY provider_payment_ref').all();
 assert.deepEqual(rows.map(x=>x.classification),['zero_setup_observed','early_receipt_observed','late_or_ineligible_setup']);
 const e=x.sql.prepare("SELECT * FROM plus_trial_live_provider_evidence WHERE classification='zero_setup_observed'").get();
 assert.throws(()=>x.sql.prepare("INSERT INTO plus_trial_live_verified_activation VALUES (?,?,?,?,?,?,'payfast_live_itn_and_independent_schedule')").run(reference,e.provider_payment_ref,e.mandate_digest,now,bill,now));
 assert.equal((await x.access()).entitled,false);
});

test('independent live schedule adapter validates exact provider response and atomically activates once',async t=>{
 const x=fixture(t);assert.equal((await x.capture()).ok,true);
 const env={...x.env,PAYFAST_TRIAL_LIVE_SCHEDULE_VERIFICATION_ENABLED:'true'};
 let calls=0;
 const provider={token,status:1,status_text:'ACTIVE',amount:15722,frequency:3,cycles:0,cycles_complete:0,run_date:'2026-12-14T00:00:00+02:00'};
 const activation=(fields={},extra={})=>activateVerifiedLiveTrial({env,reference,verifiedMemberId:memberId,clock:()=>now,fetchImpl:async(url,opt)=>{
  calls++;assert.equal(url,'https://api.payfast.co.za/subscriptions/'+token+'/fetch');assert.equal(opt.method,'GET');assert.equal(opt.redirect,'manual');assert.equal(opt.headers['merchant-id'],merchant);assert.match(opt.headers.signature,/^[a-f0-9]{32}$/);
  return new Response(JSON.stringify({code:200,status:'success',data:{response:{...provider,...fields}}}));
 },...extra});
 assert.equal((await activation({}, {env:x.env})).activated,false);
 assert.equal((await activation({}, {verifiedMemberId:'different_member'})).activated,false);
 assert.equal(calls,0);
 for(const fields of [{amount:15723},{frequency:6},{cycles:1},{cycles_complete:1},{run_date:'2026-12-14'},{run_date:'2026-12-13T23:59:59+02:00'},{status_text:'CANCELLED'},{token:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'}]){
  assert.equal((await activation(fields)).activated,false);
 }
 assert.equal((await x.access()).entitled,false);
 assert.equal(x.sql.prepare('SELECT count(*) n FROM plus_trial_live_verified_activation').get().n,0);
 assert.equal((await activation()).activated,true);
 assert.equal((await x.access()).entitled,true);
 assert.equal(x.sql.prepare('SELECT count(*) n FROM plus_trial_live_verified_activation').get().n,1);
 const before=calls;assert.equal((await activation()).reason,'already_activated');assert.equal(calls,before);
});
test('cancellation winning during independent schedule fetch blocks all activation writes',async t=>{
 const x=fixture(t);assert.equal((await x.capture()).ok,true);
 const env={...x.env,PAYFAST_TRIAL_LIVE_SCHEDULE_VERIFICATION_ENABLED:'true'};
 const r=await activateVerifiedLiveTrial({env,reference,verifiedMemberId:memberId,clock:()=>now,fetchImpl:async()=>{
  x.sql.prepare("UPDATE plus_trial_reservations SET status='cancel_pending',cancel_requested_ms=? WHERE reference=?").run(now,reference);
  return new Response(JSON.stringify({code:200,status:'success',data:{response:{token,status:1,status_text:'ACTIVE',amount:15722,frequency:3,cycles:0,cycles_complete:0,run_date:'2026-12-14T00:00:00+02:00'}}}));
 }});
 assert.equal(r.activated,false);assert.equal(x.sql.prepare('SELECT count(*) n FROM plus_trial_live_verified_activation').get().n,0);
 assert.equal((await x.access()).entitled,false);
});

test('live cancellation persists intent before contacting provider and independently verifies cancellation',async t=>{
 const x=fixture(t),env={...x.env,PAYFAST_TRIAL_LIVE_CANCELLATION_ENABLED:'true',PAYFAST_TRIAL_LIVE_ITN_ENABLED:'false',KINDELORA_LIVE_TRIAL_ACCESS_RELEASE_APPROVED:'false'};
 assert.equal((await x.capture()).ok,true);
 const calls=[];let cancelled=false,allow=false;
 const run=(extra={})=>cancelLiveTrial({env,reference,verifiedMemberId:memberId,clock:()=>now,fetchImpl:async(url,opt)=>{
  assert.equal(x.sql.prepare('SELECT status FROM plus_trial_reservations').get().status,'cancel_pending');
  calls.push(opt.method);assert.match(url,new RegExp('^https://api.payfast.co.za/subscriptions/'+token+'/(fetch|cancel)$'));assert.equal(opt.redirect,'manual');
  if(opt.method==='PUT'){if(allow)cancelled=true;return new Response(JSON.stringify({code:200,status:'success',data:{response:true}}));}
  return new Response(JSON.stringify({code:200,status:'success',data:{response:{token,status:cancelled?3:1,status_text:cancelled?'CANCELLED':'ACTIVE'}}}));
 },...extra});
 assert.equal((await run({verifiedMemberId:'different_member'})).ok,false);
 assert.equal((await run({env:x.env})).ok,false);
 assert.equal(calls.length,0);
 assert.equal((await run()).confirmed,false);
 assert.equal(x.sql.prepare('SELECT status FROM plus_trial_reservations').get().status,'cancel_pending');
 assert.equal(x.sql.prepare('SELECT count(*) n FROM plus_trial_live_cancel_confirmations').get().n,0);
 allow=true;assert.equal((await run()).confirmed,true);
 assert.equal(x.sql.prepare('SELECT status FROM plus_trial_reservations').get().status,'cancelled');
 assert.equal(x.sql.prepare('SELECT count(*) n FROM plus_trial_live_cancel_confirmations').get().n,1);
 assert.deepEqual(calls,['GET','PUT','GET','GET','PUT','GET']);
 assert.equal((await run()).confirmed,true);assert.equal(calls.length,6);
 assert.equal((await cancelRoute({request:x.request,env:{}})).status,503);
});
test('unknown and late distinct mandates remain pending until independently confirmed',async t=>{
 const x=fixture(t),env={...x.env,PAYFAST_TRIAL_LIVE_CANCELLATION_ENABLED:'true'};
 let calls=0,providerToken=token,denyFetch=false;
 const run=()=>cancelLiveTrial({env,reference,verifiedMemberId:memberId,clock:()=>now,fetchImpl:async(url,opt)=>{
  calls++;assert.equal(opt.method,'GET');assert.equal(url,'https://api.payfast.co.za/subscriptions/'+providerToken+'/fetch');
  if(denyFetch)return new Response('unavailable',{status:503});
  return new Response(JSON.stringify({code:200,status:'success',data:{response:{token:providerToken,status_text:'CANCELLED'}}}));
 }});
 assert.equal((await run()).confirmed,false);assert.equal(calls,0);
 assert.equal((await x.capture()).ok,true);
 assert.equal((await run()).confirmed,true);
 providerToken='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
 assert.equal((await x.capture({pf_payment_id:'late-other',token:providerToken})).ok,true);
 denyFetch=true;assert.equal((await run()).confirmed,false);
 denyFetch=false;assert.equal((await run()).confirmed,true);
 assert.equal(x.sql.prepare('SELECT count(*) n FROM plus_trial_live_cancel_confirmations').get().n,2);
});
test('expired trial remains cancellable; local state alone cannot claim provider cancellation',async t=>{
 const x=fixture(t),env={...x.env,PAYFAST_TRIAL_LIVE_CANCELLATION_ENABLED:'true'};
 x.sql.exec("UPDATE plus_trial_reservations SET status='expired'");
 assert.throws(()=>x.sql.prepare("UPDATE plus_trial_reservations SET status='cancelled',cancel_requested_ms=?,provider_cancelled_ms=?").run(now,now));
 const r=await cancelLiveTrial({env,reference,verifiedMemberId:memberId,clock:()=>now,fetchImpl:async()=>{throw Error('must not fetch unknown token');}});
 assert.equal(r.confirmed,false);assert.equal(x.sql.prepare('SELECT status FROM plus_trial_reservations').get().status,'cancel_pending');
});

test('automatic reconciliation activates only after the actual persisted zero-value evidence and exact schedule',async t=>{
 const x=fixture(t),env={...x.env,PAYFAST_TRIAL_LIVE_RECONCILIATION_ENABLED:'true',PAYFAST_TRIAL_LIVE_CANCELLATION_ENABLED:'true',PAYFAST_TRIAL_LIVE_SCHEDULE_VERIFICATION_ENABLED:'true'};
 let calls=0;
 const run=()=>reconcileLiveTrial({env,reference,clock:()=>now,fetchImpl:async(url,opt)=>{calls++;assert.equal(opt.method,'GET');assert.equal(url,'https://api.payfast.co.za/subscriptions/'+token+'/fetch');return new Response(JSON.stringify({code:200,status:'success',data:{response:{token,status:1,status_text:'ACTIVE',amount:15722,frequency:3,cycles:0,cycles_complete:0,run_date:'2026-12-14T00:00:00+02:00'}}}));}});
 assert.equal((await run()).state,'awaiting_provider_evidence');assert.equal(calls,0);
 assert.equal((await x.capture()).ok,true);
 assert.equal((await run()).state,'trial_activated');assert.equal(calls,1);
 assert.equal((await run()).state,'trial_activated');assert.equal(calls,1);
 assert.equal((await x.access()).entitled,true);
});
test('automatic reconciliation cancels a late zero-setup mandate, not a positive payment',async t=>{
 const x=fixture(t),env={...x.env,PAYFAST_TRIAL_LIVE_RECONCILIATION_ENABLED:'true',PAYFAST_TRIAL_LIVE_CANCELLATION_ENABLED:'true',PAYFAST_TRIAL_LIVE_SCHEDULE_VERIFICATION_ENABLED:'true'};
 const at=bill-1000;let calls=0;
 assert.equal((await x.capture({}, {nowMs:at})).ok,true);
 const r=await reconcileLiveTrial({env,reference,clock:()=>at,fetchImpl:async(url,opt)=>{calls++;assert.equal(opt.method,'GET');return new Response(JSON.stringify({code:200,status:'success',data:{response:{token,status_text:'CANCELLED'}}}));}});
 assert.equal(r.state,'known_mandates_cancelled');assert.equal(calls,1);assert.equal(x.sql.prepare('SELECT status FROM plus_trial_reservations').get().status,'cancelled');
});
test('positive receipt is quarantined for exact settlement integration, never inferred paid membership',async t=>{
 const x=fixture(t),env={...x.env,PAYFAST_TRIAL_LIVE_RECONCILIATION_ENABLED:'true',PAYFAST_TRIAL_LIVE_CANCELLATION_ENABLED:'true',PAYFAST_TRIAL_LIVE_SCHEDULE_VERIFICATION_ENABLED:'true'};
 assert.equal((await x.capture({amount_gross:'157.22'}, {nowMs:bill})).ok,true);
 let calls=0;
 const r=await reconcileLiveTrial({env,reference,clock:()=>bill,fetchImpl:async()=>{calls++;throw Error('must not fetch or cancel');}});
 assert.equal(r.state,'positive_payment_review_required');assert.equal(r.complete,false);assert.equal(calls,0);assert.equal((await x.access(bill)).entitled,false);assert.equal(x.sql.prepare('SELECT count(*) n FROM plus_trial_verified_conversions').get().n,0);
});

const customer='customer_trial_01',paymentId='12345678',at=bill+5000,received=bill+1000;
const historyHeader='Date,Type,Sign,Party,Name,Description,Currency,Funding Type,Gross,Fee,Net,Balance,M Payment ID,PF Payment ID';
function paidFixture(x,{plan='monthly',amount=15722,binding=true}={}){
 const iso=n=>new Date(n).toISOString();
 x.sql.prepare('INSERT INTO plus_customers VALUES (?,?)').run(customer,memberId);
 if(binding)x.sql.prepare('INSERT INTO plus_trial_live_order_bindings VALUES (?,?,?,?,?,?,?,?,?,?)').run(reference,customer,plan,plan==='monthly'?899:8999,amount,'server_verified','quote_fixture_1',iso(now-3000),iso(now+500000),iso(now-2000));
 assert.equal(x.sql.prepare('SELECT count(*) n FROM plus_orders').get().n,0);
}
async function receiptFixture(t,opts={}){
 const x=fixture(t,opts),amount=opts.amount??15722;paidFixture(x,opts);await x.capture();
 const e=x.sql.prepare('SELECT * FROM plus_trial_live_provider_evidence').get();
 x.sql.prepare("INSERT INTO plus_trial_live_verified_activation VALUES (?,?,?,?,?,?,'payfast_live_itn_and_independent_schedule')").run(reference,e.provider_payment_ref,e.mandate_digest,now,bill,now);
 assert.equal((await x.capture({pf_payment_id:paymentId,amount_gross:(amount/100).toFixed(2)},{nowMs:received})).ok,true);
 const env={...x.env,PAYFAST_TRIAL_LIVE_PAYMENT_HISTORY_ENABLED:'true',PAYFAST_TRIAL_LIVE_HISTORY_TIMEZONE_VERIFIED:'Africa/Johannesburg',PAYFAST_TRIAL_LIVE_CONVERSION_ENABLED:'true',PAYFAST_TRIAL_LIVE_RECONCILIATION_ENABLED:'true',PAYFAST_TRIAL_LIVE_SCHEDULE_VERIFICATION_ENABLED:'true',PAYFAST_TRIAL_LIVE_CANCELLATION_ENABLED:'true'};
 let calls=0;
 const provider=({time='2026-12-14 00:00:00',gross=(amount/100).toFixed(2),query={},historyExtra=''}={})=>async(url,opt)=>{
  calls++;assert.equal(opt.method,'GET');assert.equal(opt.redirect,'manual');assert.match(opt.headers.signature,/^[a-f0-9]{32}$/);
  if(url==='https://api.payfast.co.za/process/query/'+paymentId)return new Response(JSON.stringify({code:200,status:'success',data:{response:{pf_payment_id:Number(paymentId),m_payment_id:reference,status:'COMPLETE',amount,cc_status:'00',...query}}}));
  assert.equal(url,'https://api.payfast.co.za/transactions/history?from=2026-12-14&to=2026-12-14&limit=1000&offset=0');
  return new Response(JSON.stringify({response:historyHeader+'\r\n'+time+',FUNDS_RECEIVED,CREDIT,"Fixture, private",test,,ZAR,CC,'+gross+',-1.00,1.00,1.00,'+reference+','+paymentId+'\r\n'+historyExtra}));
 };
 return {x,env,provider,verify:(opts={})=>verifyFirstTrialPayment({env,reference,clock:()=>at,fetchImpl:provider(opts)}),commit:()=>commitVerifiedFirstTrialConversion({env,reference,clock:()=>at}),calls:()=>calls};
}
test('first receipt: exact independently verified payment and payment history, no early or mismatched conversion',async t=>{
 const f=await receiptFixture(t);
 const disabled=await verifyFirstTrialPayment({env:{...f.env,PAYFAST_TRIAL_LIVE_HISTORY_TIMEZONE_VERIFIED:''},reference,clock:()=>at,fetchImpl:f.provider()});
 assert.equal(disabled.verified,false);assert.equal(f.calls(),0);
 assert.equal((await f.verify({query:{amount:15723}})).verified,false);
 assert.equal((await f.verify({time:'2026-12-13 23:59:59'})).verified,false);
 assert.equal((await f.verify({gross:'157.23'})).verified,false);
 assert.equal((await f.commit()).committed,false);
 assert.equal(f.x.sql.prepare('SELECT count(*) n FROM plus_trial_verified_conversions').get().n,0);
 assert.equal((await f.verify()).verified,true);
 const e=f.x.sql.prepare('SELECT * FROM plus_trial_live_verified_first_receipts').get();
 assert.equal(e.paid_ms,bill);assert.equal(e.amount_minor,15722);assert.equal(JSON.stringify(e).includes('Fixture, private'),false);
 assert.equal((await f.verify()).verified,true);assert.equal(f.x.sql.prepare('SELECT count(*) n FROM plus_trial_live_verified_first_receipts').get().n,1);
});
for(const [plan,amount,periodEnd] of [['monthly',15722,'2027-01-13T22:00:00.000Z'],['annual',157220,'2027-12-13T22:00:00.000Z']]){
 test('atomic first paid conversion and idempotent finance linkage: '+plan,async t=>{
  const f=await receiptFixture(t,{plan,amount});
  const result=await reconcileLiveTrial({env:f.env,reference,clock:()=>at,fetchImpl:f.provider()});
  assert.equal(result.state,'first_payment_converted');
  const sql=f.x.sql;
  assert.equal(sql.prepare('SELECT status FROM plus_orders').get().status,'paid');
  assert.equal(sql.prepare('SELECT current_period_end FROM plus_subscriptions').get().current_period_end,periodEnd);
  assert.equal(sql.prepare('SELECT payment_reference FROM plus_payment_reconciliations').get().payment_reference,paymentId);
  assert.equal(sql.prepare('SELECT provider_subscription_token FROM plus_payfast_recurring_links').get().provider_subscription_token,token);
  const c=sql.prepare('SELECT * FROM plus_trial_verified_conversions').get();assert.equal(c.first_paid_ms,bill);assert.equal(c.amount_minor,amount);
  assert.equal((await f.commit()).reason,'already_converted');assert.equal(sql.prepare('SELECT count(*) n FROM plus_payment_events').get().n,1);
 });
}
test('conversion rolls back all commercial writes on concurrent cancellation',async t=>{
 const f=await receiptFixture(t);
 assert.equal((await f.verify()).verified,true);
 const db=f.env.DB,batch=db.batch;
 db.batch=async stmts=>{f.x.sql.prepare("UPDATE plus_trial_reservations SET status='cancel_pending',cancel_requested_ms=?").run(at);return batch(stmts);};
 assert.equal((await f.commit()).committed,false);
 assert.equal(f.x.sql.prepare('SELECT count(*) n FROM plus_orders').get().n,0);
 for(const table of ['plus_order_quotes','plus_payment_events','plus_subscriptions','plus_payfast_recurring_links','plus_payment_reconciliations','plus_trial_verified_conversions'])assert.equal(f.x.sql.prepare('SELECT count(*) n FROM '+table).get().n,0);
});
test('transaction history parser rejects malformed or ambiguous personal data payloads',()=>{
 assert.equal(parsePayfastHistory(historyHeader+'\n"unterminated'),null);
 assert.equal(parsePayfastHistory('Date,Type,Date'),null);
 assert.equal(parsePayfastHistory(historyHeader+'\r\n2026-12-14,wrong'),null);
});

test('verified receipt cannot create a paid order without original trusted quote binding',async t=>{
 const f=await receiptFixture(t,{binding:false});assert.equal((await f.verify()).verified,true);
 assert.equal((await f.commit()).committed,false);assert.equal(f.x.sql.prepare('SELECT count(*) n FROM plus_orders').get().n,0);
});
test('existing immediate pending checkout is not modified or duplicated by conversion',async t=>{
 const f=await receiptFixture(t);assert.equal((await f.verify()).verified,true);
 f.x.sql.prepare("INSERT INTO plus_orders (id,customer_id,brand,amount_minor,currency,status) VALUES (?,?,'KIN',15722,'ZAR','pending')").run('ordinary_paid_order',customer);
 assert.equal((await f.commit()).committed,false);
 assert.equal(f.x.sql.prepare('SELECT id FROM plus_orders').get().id,'ordinary_paid_order');assert.equal(f.x.sql.prepare('SELECT count(*) n FROM plus_trial_verified_conversions').get().n,0);
});
