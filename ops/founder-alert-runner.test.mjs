import test from 'node:test';
import assert from 'node:assert/strict';
import {runFounderAlertCycle} from '../functions/_lib/founder-alert-runner.mjs';
import {sourceQueries} from '../functions/_lib/founder-subscriber-alerts.mjs';

const now=Date.parse('2026-12-10T09:00:00Z'),start=now-7200000;
const sources=['initial','conversion','trial'];
function fixture({unavailable='',casFail='',missing=false,queueFail=false,backlog=false,queueRows=[]}={}){
 const cp=sources.map(source=>({source,cutover_ms:backlog?now-3*86400000:start,next_ms:backlog?now-3*86400000:start,updated_ms:backlog?now-3*86400000:start}));
 const changes=[],outbox=[],reads=[];
 const db={prepare(sql){
  if(sql.startsWith('SELECT state,COUNT(*)'))return {all:async()=>({success:true,results:queueRows})};
  if(sql.startsWith('SELECT source,cutover_ms'))return {all:async()=>({success:true,results:missing?cp.slice(0,2):cp})};
  const source=sources.find(s=>sourceQueries[s]===sql);
  if(source)return {bind:(...args)=>({all:async()=>{reads.push([source,...args]);if(source===unavailable)throw Error('offline');return {success:true,results:[]};}})};
  if(sql.startsWith('UPDATE founder_alert_scan_checkpoint'))return {bind:(...args)=>({run:async()=>{changes.push(args);return {success:true,meta:{changes:args[2]===casFail?0:1}};}})};
  if(sql.startsWith('INSERT INTO founder_subscriber_alert_outbox'))return {bind:(...args)=>({run:async()=>{outbox.push(args);return {success:!queueFail,meta:{changes:1}};}})};
  if(sql.startsWith('UPDATE founder_subscriber_alert_outbox SET state=\'review\''))return {bind:()=>({run:async()=>({success:true})})};
  if(sql.includes('RETURNING *'))return {bind:()=>({first:async()=>null})};
  throw Error('unexpected query');
 }};
 const env={DB:db,FOUNDER_ALERT_RUNNER_ENABLED:'true',FOUNDER_ALERTS_ENABLED:'true',FOUNDER_ALERT_BRAND:'KIN',FOUNDER_ALERT_EMAIL_IDENTITY_VERIFIED:'true',FOUNDER_ALERTS_FREE_QUOTA_VERIFIED:'true',FOUNDER_ALERT_OWNER_MEMBER_ID:'owner_test123',FOUNDER_ALERT_EXCLUDED_MEMBER_IDS_JSON:'[]',FOUNDER_ALERT_TO:'owner@example.test',FOUNDER_ALERT_FROM:'alerts@example.test',RESEND_API_KEY:'re_test',FOUNDER_ALERTS_DAILY_LIMIT:'10'};
 return {env,cp,changes,reads,outbox};
}
const run=env=>runFounderAlertCycle({env,clock:()=>now,fetchImpl:async()=>{throw Error('network prohibited');}});
test('all available sources advance independently to conservative cutoff',async()=>{
 const f=fixture(),r=await run(f.env);
 assert.equal(r.ok,true);assert.equal(r.delivery,'no_eligible_event');
 assert.equal(f.changes.length,3);assert.ok(f.changes.every(a=>a[0]===now-60000));
 assert.ok(r.scans.every(s=>s.state==='caught_up'));
});
test('unavailable source retains checkpoint; other sources progress',async()=>{
 const f=fixture({unavailable:'conversion'}),r=await run(f.env);
 assert.equal(r.ok,false);assert.equal(r.scans.find(s=>s.source==='conversion').state,'source_unavailable');
 assert.deepEqual(f.changes.map(a=>a[2]),['initial','trial']);
});
test('missing checkpoint is not silently initialized',async()=>{
 const f=fixture({missing:true}),r=await run(f.env);
 assert.equal(r.reason,'checkpoint_unavailable');assert.equal(f.changes.length,0);
});
test('disabled runner or unverified company cannot scan or send',async()=>{
 const f=fixture();f.env.FOUNDER_ALERT_EMAIL_IDENTITY_VERIFIED='false';
 assert.equal((await run(f.env)).reason,'runner_disabled');assert.equal(f.reads.length,0);
});
test('CAS race is visible, not reported as caught up',async()=>{
 const f=fixture({casFail:'initial'}),r=await run(f.env);
 assert.equal(r.ok,false);assert.equal(r.scans.find(s=>s.source==='initial').state,'checkpoint_unconfirmed');
});
test('bounded backlog advancement preserves unprocessed interval',async()=>{
 const f=fixture({backlog:true}),r=await run(f.env);
 assert.ok(r.scans.every(s=>s.state==='backlog'));
 assert.ok(f.changes.every(a=>a[0]===now-2*86400000));
});
test('missing transport config does not advance source checkpoints',async()=>{
 const f=fixture();delete f.env.FOUNDER_ALERT_TO;
 const r=await run(f.env);assert.equal(r.ok,false);assert.equal(f.changes.length,0);
});

test('persistent review queue makes cycle unhealthy even when no eligible send exists',async()=>{
 const f=fixture({queueRows:[{state:'review',n:1}]}),r=await run(f.env);
 assert.equal(r.ok,false);assert.equal(r.queue.review,1);assert.equal(r.reason,'review_required');
});
test('quota-limited pending rows surface backlog and never imply delivery',async()=>{
 const f=fixture({queueRows:[{state:'pending',n:2}]}),r=await run(f.env);
 assert.equal(r.ok,true);assert.equal(r.backlog,true);assert.equal(r.queue.pending,2);assert.equal(r.delivery,'no_eligible_event');
});
test('malformed queue status does not report successful cycle',async()=>{
 const f=fixture({queueRows:[{state:'invalid',n:1}]}),r=await run(f.env);
 assert.equal(r.ok,false);assert.equal(r.reason,'queue_status_unavailable');
});
