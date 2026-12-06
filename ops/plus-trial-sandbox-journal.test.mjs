import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {persistSandboxTrialEvent,readSandboxTrialStatus} from '../functions/_lib/plus-trial-sandbox-journal.mjs';
const DAY=86400000,now=Date.parse('2026-12-06T10:00:00Z'),bill=Date.parse('2026-12-13T22:00:00Z');
const reservation='kin_trial_test_123',other='kin_trial_test_456';
const files=['plus-trial-sandbox-schema.sql','plus-trial-sandbox-events.sql'];
function setup(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 sql.exec('PRAGMA foreign_keys=ON');
 for(const name of files)sql.exec(readFileSync(new URL('./'+name,import.meta.url),'utf8'));
 const insert=sql.prepare('INSERT INTO kin_sandbox_trial_reservations VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
 for(const [suffix,ref,plan,amount] of [['123',reservation,'monthly',16182],['456',other,'annual',161982]])insert.run('trial-qa-fixture-'+suffix,ref,'quote_'+suffix,plan,amount,'oppel-trial-v1-2026-12-06',now,now,'notice_'+suffix,now+600000,bill,'2026-12-14');
 let afterCommitThrow=false,beforeWrite=null;
 const db={prepare(text){const stmt=sql.prepare(text);return {bind(...args){return {async first(){return stmt.get(...args)??null;},async all(){return {success:true,results:stmt.all(...args)};},async run(){if(beforeWrite){const f=beforeWrite;beforeWrite=null;await f();}const result=stmt.run(...args);if(afterCommitThrow){afterCommitThrow=false;throw Error('response lost');}return {success:true,meta:{changes:Number(result.changes)}};}};}};}};
 const base={db,productionDb:{},env:{PAYFAST_TRIAL_SANDBOX_EVENTS_ENABLED:'true',PAYFAST_SANDBOX_ISOLATED_DB_ENABLED:'true',PAYFAST_SANDBOX_DB:db}};
 return {sql,base,save:(event,nowMs=event.atMs)=>persistSandboxTrialEvent({...base,event,nowMs}),read:(reference=reservation,nowMs=now)=>readSandboxTrialStatus({...base,reference,nowMs}),loseResponse:()=>afterCommitThrow=true,interleave:f=>beforeWrite=f};
}
const event=(type,atMs=now,extra={})=>({environment:'sandbox_fixture',reference:reservation,eventRef:'event_'+type+'_123',type,atMs,...extra});
const mandate=(extra={})=>event('mandate',now,{mandateRef:'mandate_test_123',amountMinor:0,plan:'monthly',verified:true,...extra});
const payment=(extra={})=>event('first_payment',bill,{mandateRef:'mandate_test_123',paymentRef:'payment_test_123',amountMinor:16182,plan:'monthly',verified:true,...extra});
test('durable zero setup and first positive payment, no commercial entitlement',async t=>{
 const x=setup(t);assert.equal((await x.read()).status,'reserved');
 assert.equal((await x.save(mandate())).summary.status,'trialing');
 assert.equal((await x.read(reservation,now+DAY)).trialActive,true);
 assert.equal((await x.save(payment({atMs:bill-1}))).ok,false);
 assert.equal((await x.save(payment())).summary.status,'paid');
 const d=await x.read(reservation,bill);assert.equal(d.firstPositivePaymentObserved,true);assert.equal(d.paidRevenueMinor,null);assert.equal(d.commercialAccess,false);
 assert.equal(x.sql.prepare('SELECT count(*) n FROM kin_sandbox_trial_events').get().n,2);
});
test('annual trial uses its own full annual receipt',async t=>{
 const x=setup(t);assert.equal((await x.save(mandate({reference:other,eventRef:'event_mandate_456',mandateRef:'mandate_test_456',plan:'annual'}))).ok,true);
 const p=payment({reference:other,eventRef:'event_payment_456',mandateRef:'mandate_test_456',paymentRef:'payment_test_456',plan:'annual',amountMinor:161982});
 assert.equal((await x.save({...p,amountMinor:16182})).ok,false);
 assert.equal((await x.save(p)).summary.firstPositivePaymentObserved,true);
});
test('exact retry after ambiguous response acknowledges one event',async t=>{
 const x=setup(t);x.loseResponse();
 const d=await x.save(mandate());assert.equal(d.ok,true);assert.equal(d.duplicate,true);
 assert.equal((await x.save(mandate())).duplicate,true);
 assert.equal((await x.save(mandate({amountMinor:1}))).reason,'conflicting_replay');
 assert.equal(x.sql.prepare('SELECT count(*) n FROM kin_sandbox_trial_events').get().n,1);
});
test('global mandate and payment uniqueness across reservations',async t=>{
 const x=setup(t);await x.save(mandate());
 const b=mandate({reference:other,eventRef:'event_mandate_456',plan:'annual'});
 assert.equal((await x.save(b)).ok,false);
 assert.equal((await x.save({...b,mandateRef:'mandate_test_456'})).ok,true);
 await x.save(payment());
 assert.equal((await x.save(payment({reference:other,eventRef:'event_payment_456',mandateRef:'mandate_test_456',plan:'annual',amountMinor:161982}))).ok,false);
 assert.equal((await x.read(other,bill)).firstPositivePaymentObserved,false);
});
test('cancellation intent survives reload and requires matching confirmation',async t=>{
 const x=setup(t);await x.save(mandate());await x.save(event('cancel_request',now+DAY));
 assert.equal((await x.read(reservation,now+DAY)).status,'cancel_pending');
 assert.equal((await x.save(event('cancel_confirm',now+DAY+1,{mandateRef:'mandate_wrong_123',verified:true}))).ok,false);
 const r=await x.save(event('cancel_confirm',now+DAY+1,{mandateRef:'mandate_test_123',verified:true}));
 assert.equal(r.summary.providerCancellationConfirmed,true);
 assert.equal((await x.save(payment())).ok,false);
});
test('concurrent state change prevents stale write and requires revalidation',async t=>{
 const x=setup(t);
 x.interleave(async()=>{assert.equal((await x.save(event('cancel_request'))).ok,true);});
 assert.equal((await x.save(mandate())).ok,false);
 assert.equal((await x.save(mandate())).summary.status,'cancel_pending');
 assert.equal((await x.read()).trialStarted,false);
});
test('wrong binding, disabled feature, unknown fields, missing reservation fail closed',async t=>{
 const x=setup(t);
 for(const args of [{...x.base,productionDb:x.base.db},{...x.base,env:{...x.base.env,PAYFAST_TRIAL_SANDBOX_EVENTS_ENABLED:'false'}}])assert.equal((await persistSandboxTrialEvent({...args,event:mandate(),nowMs:now})).ok,false);
 assert.equal((await x.save(mandate({cardNumber:'not-allowed'}))).ok,false);
 assert.equal((await x.save(mandate({reference:'unknown_trial_123'}))).ok,false);
 assert.equal(x.sql.prepare('SELECT count(*) n FROM kin_sandbox_trial_events').get().n,0);
});
test('journal is immutable and sequence guarded by actual SQLite',async t=>{
 const x=setup(t);await x.save(mandate());
 assert.throws(()=>x.sql.exec("UPDATE kin_sandbox_trial_events SET observed_ms=0"));
 assert.throws(()=>x.sql.exec("DELETE FROM kin_sandbox_trial_events"));
 assert.throws(()=>x.sql.prepare("INSERT INTO kin_sandbox_trial_events VALUES (?,?,?,?,?,?,?,?)").run('event_invalid_123',reservation,3,'expire',now,'{}',null,null));
});
test('corrupted journal fails closed rather than granting or reporting access',async t=>{
 const x=setup(t);await x.save(mandate());
 x.sql.exec('DROP TRIGGER kin_sandbox_trial_events_no_update; UPDATE kin_sandbox_trial_events SET payload_json=\'{}\'');
 assert.equal((await x.read()).ok,false);
});
