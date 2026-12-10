import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sendClaimedFounderAlert,queueFounderAlerts} from '../functions/_lib/founder-subscriber-alert-delivery.mjs';
import {normalizeFounderAlert} from '../functions/_lib/founder-subscriber-alerts.mjs';
const now=Date.parse('2026-12-10T03:00:00.000Z');
const env={FOUNDER_ALERTS_ENABLED:'true',FOUNDER_ALERT_EMAIL_IDENTITY_VERIFIED:'true',FOUNDER_ALERT_BRAND:'KIN',FOUNDER_ALERTS_FREE_QUOTA_VERIFIED:'true',FOUNDER_ALERTS_DAILY_LIMIT:'10',FOUNDER_ALERT_TO:'owner@example.test',FOUNDER_ALERT_FROM:'notifications@example.test',RESEND_API_KEY:'re_fixture_never_real',DB:{prepare(){throw Error('unexpected database call')}}};
const row={event_key:'a'.repeat(64),state:'sending',recipient:env.FOUNDER_ALERT_TO,sender:env.FOUNDER_ALERT_FROM,first_attempt_ms:now-1000,lease_until_ms:now+120000,attempts:1,subject:'KINDELORA — New Paid PLUS Subscriber!',body:'Synthetic fixture only'};
test('provider receives a fixed private recipient, immutable payload and deterministic idempotency key',async()=>{
 const requests=[];
 const fake=async(url,options)=>{requests.push({url,headers:options.headers,payload:JSON.parse(options.body),redirect:options.redirect});return {ok:true,status:200,json:async()=>({id:'fixture_accepted_123'})}};
 const a=await sendClaimedFounderAlert({env,row,nowMs:now,fetchImpl:fake});
 const b=await sendClaimedFounderAlert({env,row:{...row,attempts:2},nowMs:now,fetchImpl:fake});
 assert.equal(a.state,'accepted');assert.equal(b.providerId,a.providerId);assert.deepEqual(requests[0],requests[1]);
 assert.equal(requests[0].url,'https://api.resend.com/emails');assert.deepEqual(requests[0].payload.to,['owner@example.test']);
 assert.equal(requests[0].headers['Idempotency-Key'],'kin-founder-alert/'+'a'.repeat(64));assert.equal(requests[0].redirect,'error');
});
test('disabled, stale lease, wrong recipient and expired retry window cannot send',async()=>{
 let called=0;const fake=async()=>{called++;throw Error('unexpected send')};
 for(const options of [{env:{...env,FOUNDER_ALERTS_ENABLED:'false'}},{env:{...env,FOUNDER_ALERTS_FREE_QUOTA_VERIFIED:'false'}},{env:{...env,FOUNDER_ALERT_EMAIL_IDENTITY_VERIFIED:'false'}},{env:{...env,FOUNDER_ALERT_BRAND:'VEL'}},{row:{...row,recipient:'other@example.test'}},{row:{...row,lease_until_ms:now}},{row:{...row,first_attempt_ms:now-12*3600000}},{row:{...row,state:'accepted'}},{row:{...row,attempts:4}}]){
  assert.equal((await sendClaimedFounderAlert({env,row,nowMs:now,fetchImpl:fake,...options})).state,'review');
 }
 assert.equal(called,0);
});
test('transient transport error and 429 are retryable, permanent failure held',async()=>{
 for(const [status,want] of [[429,'retry'],[503,'retry'],[401,'review'],[400,'review'],[409,'review']]){
  assert.equal((await sendClaimedFounderAlert({env,row,nowMs:now,fetchImpl:async()=>({ok:false,status,json:async()=>({})})})).state,want);
 }
 assert.equal((await sendClaimedFounderAlert({env,row,nowMs:now,fetchImpl:async()=>{throw Error('timeout')}})).state,'retry');
});
test('queue deduplicates same event key and retains distinct conversion event',async()=>{
 const seen=new Set(),writes=[];
 const fakeDb={prepare(sql){assert.match(sql,/ON CONFLICT\(event_key\) DO NOTHING/);return {bind(...args){return {async run(){writes.push(args);if(seen.has(args[0]))return {success:true,meta:{changes:0}};seen.add(args[0]);return {success:true,meta:{changes:1}}}}}}}};
 const ctx={sinceMs:now-60000,untilMs:now+60000,ownerMemberId:'founder_123456',excludedMemberIds:[]};
 const source_id='kin_live_trial_fixture123',member_id='member_fixture123';
 const t=normalizeFounderAlert({source_id,member_id,plan:'monthly',amount_minor:16000,trial_status:'trialing',trial_start_ms:now,trial_end_ms:now+7*86400000,next_charge_ms:now+8*86400000},'trial',ctx);
 const p=normalizeFounderAlert({source_id,member_id,plan:'monthly',amount_minor:16000,occurred_at:new Date(now).toISOString(),membership_status:'active'},'conversion',ctx);
 const snapshot={sources:[{source:'initial',available:true,events:[]},{source:'trial',available:true,events:[t]},{source:'conversion',available:true,events:[p]}]};
 const e={...env,DB:fakeDb};
 assert.equal((await queueFounderAlerts({env:e,snapshot,nowMs:now})).queued,2);
 assert.equal((await queueFounderAlerts({env:e,snapshot,nowMs:now})).queued,0);
 assert.equal(seen.size,2);assert.notEqual(writes[0][0],writes[1][0]);
 assert.doesNotMatch(JSON.stringify(writes),/member_fixture123|kin_live_trial_fixture123/);
});
