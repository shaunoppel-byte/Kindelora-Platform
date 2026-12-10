// Real SQLite persistence rehearsal; no live provider, production DB or actual email.
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {queueFounderAlerts,dispatchFounderAlert} from '../functions/_lib/founder-subscriber-alert-delivery.mjs';
const now=Date.parse('2026-12-10T10:00:00Z'),MIN=60000;
function setup(t,limit=10){
 const sqlite=new DatabaseSync(':memory:');t.after(()=>sqlite.close());
 for(const path of ['founder-subscriber-alerts-schema.sql','founder-alert-checkpoint-schema.sql']){
  const sql=readFileSync(new URL(path,import.meta.url),'utf8');sqlite.exec(sql);sqlite.exec(sql);
 }
 const db={prepare(sql){const stmt=sqlite.prepare(sql);return {bind(...args){return {run:async()=>({success:true,meta:{changes:Number(stmt.run(...args).changes)}}),first:async()=>stmt.get(...args)??null,all:async()=>({success:true,results:stmt.all(...args)})};}};}};
 const env={DB:db,FOUNDER_ALERTS_ENABLED:'true',FOUNDER_ALERT_BRAND:'KIN',FOUNDER_ALERT_EMAIL_IDENTITY_VERIFIED:'true',FOUNDER_ALERTS_FREE_QUOTA_VERIFIED:'true',FOUNDER_ALERT_TO:'owner@example.test',FOUNDER_ALERT_FROM:'alerts@example.test',RESEND_API_KEY:'re_fixture',FOUNDER_ALERTS_DAILY_LIMIT:String(limit)};
 const all=()=>sqlite.prepare('SELECT * FROM founder_subscriber_alert_outbox ORDER BY event_key').all();
 const paid=(id)=>({eventKey:'paid:kin_fixture_'+id,type:'paid',source:'initial',plan:'monthly',amountMinor:12000,occurredMs:now-MIN,membershipStatus:'active'});
 const enqueue=(...events)=>queueFounderAlerts({env,nowMs:now,snapshot:{sources:[{source:'initial',available:true,events},{source:'conversion',available:true,events:[]},{source:'trial',available:true,events:[]}]}});
 return {sqlite,env,all,paid,enqueue};
}
const accepted=(id='fixture_email_0001')=>new Response(JSON.stringify({id}),{status:200});
test('real schema deduplicates event, persists acceptance, prevents replay and payload edit',async t=>{
 const f=setup(t);const e=f.paid('0001');
 assert.equal((await f.enqueue(e)).queued,1);assert.equal((await f.enqueue(e)).queued,0);
 let sends=0;const transport=async()=>{sends++;return accepted();};
 assert.equal((await dispatchFounderAlert({env:f.env,clock:()=>now,fetchImpl:transport})).state,'accepted');
 assert.equal((await dispatchFounderAlert({env:f.env,clock:()=>now,fetchImpl:transport})).state,'no_eligible_event');
 const [row]=f.all();assert.equal(row.state,'accepted');assert.equal(row.attempts,1);assert.equal(sends,1);assert.equal(row.claim_nonce,null);
 assert.throws(()=>f.sqlite.exec("UPDATE founder_subscriber_alert_outbox SET body='changed'"));
});
test('concurrent dispatch acquires one lease; retry retains exact provider idempotency key and payload',async t=>{
 const f=setup(t);await f.enqueue(f.paid('0002'));
 const attempts=[];let release;const gate=new Promise(r=>{release=r;});
 const send=async(url,opt)=>{attempts.push([opt.headers['Idempotency-Key'],opt.body]);await gate;return new Response(null,{status:503});};
 const first=dispatchFounderAlert({env:f.env,clock:()=>now,fetchImpl:send});
 for(let i=0;i<20&&attempts.length===0;i++)await new Promise(r=>setImmediate(r));
 assert.equal(attempts.length,1);
 assert.equal((await dispatchFounderAlert({env:f.env,clock:()=>now,fetchImpl:async()=>{throw Error('must not send');}})).state,'no_eligible_event');
 release();assert.equal((await first).state,'retry');
 assert.equal((await dispatchFounderAlert({env:f.env,clock:()=>now+5*MIN,fetchImpl:async(url,opt)=>{attempts.push([opt.headers['Idempotency-Key'],opt.body]);return accepted();}})).state,'accepted');
 assert.deepEqual(attempts[0],attempts[1]);assert.equal(f.all()[0].attempts,2);
});
test('expired ambiguous sending lease goes to review after maximum attempts',async t=>{
 const f=setup(t);await f.enqueue(f.paid('0003'));
 f.sqlite.prepare("UPDATE founder_subscriber_alert_outbox SET state='sending',attempts=3,first_attempt_ms=?,lease_until_ms=?,claim_nonce='expired'").run(now-10*MIN,now-MIN);
 let sends=0;const r=await dispatchFounderAlert({env:f.env,clock:()=>now,fetchImpl:async()=>{sends++;return accepted();}});
 assert.equal(r.state,'no_eligible_event');assert.equal(sends,0);assert.equal(f.all()[0].state,'review');
});
test('daily new-event cap enforced in database; second event retained',async t=>{
 const f=setup(t,1);await f.enqueue(f.paid('0004'),f.paid('0005'));
 assert.equal((await dispatchFounderAlert({env:f.env,clock:()=>now,fetchImpl:async()=>accepted()})).state,'accepted');
 assert.equal((await dispatchFounderAlert({env:f.env,clock:()=>now,fetchImpl:async()=>{throw Error('must not send');}})).state,'no_eligible_event');
 assert.deepEqual(f.all().map(r=>r.state).sort(),['accepted','pending']);
});
test('checkpoint schema requires explicit initialization and rejects backward progress or changed cutover',t=>{
 const f=setup(t),db=f.sqlite;assert.equal(db.prepare('SELECT COUNT(*) AS n FROM founder_alert_scan_checkpoint').get().n,0);
 db.prepare("INSERT INTO founder_alert_scan_checkpoint VALUES('initial',?,?,?)").run(now-MIN,now-MIN,now-MIN);
 assert.equal(db.prepare("UPDATE founder_alert_scan_checkpoint SET next_ms=?,updated_ms=? WHERE source='initial' AND next_ms=?").run(now,now,now-MIN).changes,1);
 assert.equal(db.prepare("UPDATE founder_alert_scan_checkpoint SET next_ms=?,updated_ms=? WHERE source='initial' AND next_ms=?").run(now,now,now-MIN).changes,0);
 assert.throws(()=>db.prepare("UPDATE founder_alert_scan_checkpoint SET next_ms=?").run(now-MIN));
 assert.throws(()=>db.prepare("UPDATE founder_alert_scan_checkpoint SET cutover_ms=?").run(now-2*MIN));
});
