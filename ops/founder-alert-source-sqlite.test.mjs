// Real repository migration/query rehearsal. Synthetic records only; no provider or production DB.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {reconcileFounderAlertHistory} from '../functions/_lib/founder-alert-history-replay.mjs';
import {collectFounderAlerts} from '../functions/_lib/founder-subscriber-alerts.mjs';
const DAY=86400000,start=Date.parse('2026-12-01T10:00:00Z'),now=start+8*DAY;
const iso=n=>new Date(n).toISOString();
const context={sinceMs:start-1000,untilMs:now,ownerMemberId:'owner_fixture',excludedMemberIds:['excluded_fixture']};
function setup(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 for(const path of ['migrations/0001_member_identity.sql','migrations/0001_plus_persistence.sql','migrations/0006_plus_order_quotes.sql','migrations/20261123_plus_payfast_recurring_linkage.sql','ops/plus-trial-schema.sql','ops/plus-trial-live-provider-schema.sql','ops/plus-trial-live-first-receipt-schema.sql','ops/plus-trial-finance-schema.sql','ops/plus-trial-live-conversion-schema.sql']){
  sql.exec(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
 }
 const run=(q,...a)=>sql.prepare(q).run(...a);
 const db={prepare(q){return {bind:(...args)=>({all:async()=>({success:true,results:sql.prepare(q).all(...args)})})}}};
 function member(m,{verified=true}={}){
  run('INSERT INTO members(id,email_normalized,password_salt,password_hash,email_verified_at) VALUES(?,?,?,?,?)',m,m+'@example.test','fixture','fixture',verified?iso(start):null);
  run('INSERT INTO plus_customers(id,identity_subject) VALUES(?,?)','customer_'+m,m);
 }
 function paid(m,id,{fx='server_verified',event=true,reconcile=true,status='paid',at=start+DAY,period=now+DAY*30,quote='quote_'+m,plan='monthly',quoted=start,expires=start+DAY,accepted=start}={}){
  const c='customer_'+m,p='payment_'+m,s='subscription_'+m,amount=12000;
  run("INSERT INTO plus_orders(id,customer_id,brand,amount_minor,currency,status,payment_reference) VALUES(?,?,'KIN',?,'ZAR',?,?)",id,c,amount,status,p);
  run('INSERT INTO plus_order_quotes VALUES(?,?,?,?,?,?,?,?,?)',id,plan,plan==='monthly'?899:8999,amount,fx,quote,iso(quoted),iso(expires),iso(accepted));
  run("INSERT INTO plus_subscriptions(id,customer_id,brand,status,current_period_end) VALUES(?,?,'KIN','active',?)",s,c,iso(period));
  run('INSERT INTO plus_payfast_recurring_links(initial_order_id,subscription_id,customer_id,plan_id,expected_zar_minor) VALUES(?,?,?,?,?)',id,s,c,plan,amount);
  if(event)run("INSERT INTO plus_payment_events(id,order_id,provider,provider_event_reference,event_type,verified_at) VALUES(?,?,'PayFast',?,'COMPLETE',?)",'event_'+m,id,p,iso(at));
  if(reconcile)run("INSERT INTO plus_payment_reconciliations VALUES(?,?,?,'payfast_itn_and_server_validation',?,'ZAR')",id,p,iso(at),amount);
  return p;
 }
 function trial(m,{activated=true,zero=true,bind=false}={}){
  const ref='kin_live_trial_'+m,digest='a'.repeat(48)+m.padEnd(16,'x').slice(0,16),billing=start+7*DAY,quote='quote_'+m,p='setup_'+m;
  run("INSERT INTO plus_trial_reservations(member_id,reference,quote_ref,plan,currency,recurring_minor,terms_version,accepted_ms,notice_ms,billing_date,earliest_charge_ms) VALUES(?,?,?,'monthly','ZAR',12000,'oppel-trial-v1-2026-12-06',?,?,?,?)",m,ref,quote,start,start,iso(billing+7200000).slice(0,10),billing);
  if(bind)run("INSERT INTO plus_trial_live_order_bindings VALUES(?,?,'monthly',899,12000,'server_verified',?,?,?,?)",ref,'customer_'+m,quote,iso(start-1000),iso(start+DAY),iso(start));
  if(zero)run("INSERT INTO plus_trial_live_provider_evidence VALUES(?,?,?,0,?,?,?,'zero_setup_observed',?,?,'payfast_live_itn_and_server_validation')",p,ref,'10000001',digest,'x'.repeat(129),iso(billing+7200000).slice(0,10),'b'.repeat(64),start);
  if(activated)run("INSERT INTO plus_trial_live_verified_activation VALUES(?,?,?,?,?,?,'payfast_live_itn_and_independent_schedule')",ref,p,digest,start,billing,start);
  return {ref,digest,billing,quote};
 }
 return {sql,run,db,member,paid,trial,read:()=>collectFounderAlerts(db,context)};
}
const events=(s,k)=>s.sources.find(x=>x.source===k).events;
test('exact commercial migration joins include verified initial payment only',async t=>{
 const f=setup(t);
 for(const m of ['real_member','owner_fixture','excluded_fixture','test-fixture','unverified_member','unreconciled_member','noevent_member','sandbox_member','pending_member']){
  f.member(m,{verified:m!=='unverified_member'});
  f.paid(m,'kin_'+m,{reconcile:m!=='unreconciled_member',event:m!=='noevent_member',fx:m==='sandbox_member'?'sandbox':'server_verified',status:m==='pending_member'?'pending':'paid'});
 }
 const r=await f.read();assert.equal(r.complete,true);
 assert.deepEqual(events(r,'initial').map(x=>x.eventKey),['paid:kin_real_member']);assert.equal(events(r,'conversion').length,0);
});
test('actual trial activation trigger and source exclude reservation and zero setup without schedule',async t=>{
 const f=setup(t);
 for(const m of ['trial_customer','trial_reserved','trial_zero','owner_fixture']){
  f.member(m);f.trial(m,{activated:['trial_customer','owner_fixture'].includes(m),zero:m!=='trial_reserved'});
 }
 const r=await f.read();assert.equal(r.complete,true);
 assert.deepEqual(events(r,'trial').map(x=>x.eventKey),['trial:kin_live_trial_trial_customer']);
 assert.equal(events(r,'initial').length,0);
});
test('verified receipt alone does not count as a conversion; exact atomic ledger evidence is required',async t=>{
 const f=setup(t),m='convert_member';f.member(m);const a=f.trial(m,{bind:true}),p='payment_'+m;
 f.run("INSERT INTO plus_trial_live_provider_evidence VALUES(?,?,?,12000,?,?,?,'positive_receipt_observed',?,?,'payfast_live_itn_and_server_validation')",p,a.ref,'10000001',a.digest,'y'.repeat(129),iso(a.billing+7200000).slice(0,10),'c'.repeat(64),a.billing);
 f.run("INSERT INTO plus_trial_live_verified_first_receipts VALUES(?,?,?,?,?,?,'payfast_live_itn_query_and_history')",a.ref,p,a.digest,12000,a.billing,a.billing);
 assert.equal(events(await f.read(),'conversion').length,0);
 f.paid(m,a.ref,{at:a.billing,quote:a.quote,quoted:start-1000,expires:start+DAY,accepted:start});
 assert.equal(events(await f.read(),'conversion').length,0);
 f.run("INSERT INTO plus_trial_verified_conversions VALUES(?,?,?,?,1,'payfast_itn_and_server_validation')",a.ref,p,a.billing,12000);
 const r=await f.read();assert.equal(r.complete,true);assert.equal(events(r,'initial').length,0);
 assert.deepEqual(events(r,'conversion').map(x=>x.eventKey),['paid:'+a.ref]);
 assert.deepEqual(events(r,'trial').map(x=>x.eventKey),['trial:'+a.ref]);
});
test('missing production candidate schema is unavailable rather than verified zero',async t=>{
 const f=setup(t);f.sql.exec('DROP TABLE plus_trial_verified_conversions');
 const r=await f.read();assert.equal(r.complete,false);
 assert.equal(r.sources.find(x=>x.source==='conversion').available,false);
 assert.equal(r.sources.find(x=>x.source==='initial').available,true);
});

function replayFixture(t){
 const f=setup(t);
 for(const file of ['founder-subscriber-alerts-schema.sql','founder-alert-checkpoint-schema.sql','founder-alert-replay-schema.sql'])f.sql.exec(readFileSync(new URL(file,import.meta.url),'utf8'));
 for(const source of ['initial','conversion','trial']){
  f.run('INSERT INTO founder_alert_scan_checkpoint VALUES(?,?,?,?)',source,start,now-1000,now);
  f.run('INSERT INTO founder_alert_replay_checkpoint VALUES(?,?,?,?,?,?)',source,start,start,now-1000,0,now);
 }
 const db={prepare(q){const stmt=f.sql.prepare(q);return {all:async()=>({success:true,results:stmt.all()}),bind:(...args)=>({all:async()=>({success:true,results:stmt.all(...args)}),run:async()=>({success:true,meta:{changes:Number(stmt.run(...args).changes)}})})}}};
 const env={DB:db,FOUNDER_ALERT_HISTORY_REPLAY_ENABLED:'true',FOUNDER_ALERT_RUNNER_ENABLED:'true',FOUNDER_ALERTS_ENABLED:'true',FOUNDER_ALERT_BRAND:'KIN',FOUNDER_ALERT_EMAIL_IDENTITY_VERIFIED:'true',FOUNDER_ALERTS_FREE_QUOTA_VERIFIED:'true',FOUNDER_ALERT_OWNER_MEMBER_ID:'owner_fixture',FOUNDER_ALERT_EXCLUDED_MEMBER_IDS_JSON:'["excluded_fixture"]',FOUNDER_ALERT_TO:'owner@example.test',FOUNDER_ALERT_FROM:'alerts@example.test',RESEND_API_KEY:'re_fixture',FOUNDER_ALERTS_DAILY_LIMIT:'10'};
 return {...f,env,cycle:()=>reconcileFounderAlertHistory({env,clock:()=>now}),count:()=>f.sql.prepare('SELECT COUNT(*) AS n FROM founder_subscriber_alert_outbox').get().n};
}
test('historical sweep recovers late record after previous complete generation, dedupes on repetition and never sends',async t=>{
 const f=replayFixture(t);
 for(let i=0;i<8;i++)assert.equal((await f.cycle()).ok,true);
 assert.equal(f.count(),0);
 f.member('late_member');f.paid('late_member','kin_late_member',{at:start+1000});
 assert.equal((await f.cycle()).sources[0].state,'generation_started');
 assert.equal((await f.cycle()).ok,true);assert.equal(f.count(),1);
 for(let i=0;i<10;i++)assert.equal((await f.cycle()).ok,true);
 assert.equal(f.count(),1);
 assert.equal(f.sql.prepare('SELECT state FROM founder_subscriber_alert_outbox').get().state,'pending');
});
test('replay never reaches pre-cutover event and missing source retains cursor',async t=>{
 const f=replayFixture(t);f.member('before_member');f.paid('before_member','kin_before_member',{at:start-1000});
 f.sql.exec('DROP TABLE plus_trial_verified_conversions');
 const r=await f.cycle();assert.equal(r.ok,false);assert.equal(f.count(),0);
 assert.equal(f.sql.prepare("SELECT next_ms FROM founder_alert_replay_checkpoint WHERE source='conversion'").get().next_ms,start);
 assert.equal(f.sql.prepare("SELECT next_ms FROM founder_alert_replay_checkpoint WHERE source='initial'").get().next_ms,start+DAY);
});
test('replay schema rejects arbitrary resets and mismatched cutover fails closed',async t=>{
 const f=replayFixture(t);assert.throws(()=>f.sql.exec("UPDATE founder_alert_replay_checkpoint SET generation=generation+1"));
 f.sql.exec("DELETE FROM founder_alert_replay_checkpoint WHERE source='trial'");
 assert.equal((await f.cycle()).state,'checkpoint_unavailable');
 assert.equal(f.count(),0);
});
test('disabled historical sweep cannot access storage',async()=>{
 const r=await reconcileFounderAlertHistory({env:{FOUNDER_ALERT_HISTORY_REPLAY_ENABLED:'false',DB:{prepare(){throw Error('must not access');}}}});
 assert.equal(r.state,'disabled');
});
