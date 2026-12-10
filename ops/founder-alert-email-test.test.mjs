import test from 'node:test';
import assert from 'node:assert/strict';
import {testFounderAlertEmail} from '../functions/_lib/founder-alert-email-test.mjs';
import {createAlertSchedulerHandler} from '../functions/api/internal/founder-alert-scheduler.js';
const now=Date.parse('2026-12-10T10:00:00Z');
const env={FOUNDER_ALERT_TEST_APPROVED:'true',FOUNDER_ALERT_TEST_FREE_QUOTA_VERIFIED:'true',FOUNDER_ALERT_BRAND:'KIN',FOUNDER_ALERT_TO:'fixture@example.test',FOUNDER_ALERT_FROM:'KINDELORA <noreply@oppelenterprises.co.za>',REGISTRATION_FROM_EMAIL:'KINDELORA <noreply@oppelenterprises.co.za>',RESEND_API_KEY:'re_fixture',FOUNDER_ALERT_TEST_EXPIRES_UTC:'2026-12-10T12:00:00Z'};
test('labelled test uses only configured recipient and existing exact sender, fixed idempotency key',async()=>{
 const calls=[];const fetchImpl=async(url,opt)=>{calls.push({url,opt});return Response.json({id:'provider_fixture'});};
 for(let i=0;i<2;i++)assert.deepEqual(await testFounderAlertEmail({env,clock:()=>now,fetchImpl}),{state:'provider_accepted'});
 assert.equal(calls.length,2);
 const {url,opt}=calls[0];assert.equal(url,'https://api.resend.com/emails');assert.equal(opt.redirect,'manual');
 assert.equal(opt.headers['Idempotency-Key'],calls[1].opt.headers['Idempotency-Key']);
 const data=JSON.parse(opt.body);assert.deepEqual(data.to,[env.FOUNDER_ALERT_TO]);assert.equal(data.from,env.REGISTRATION_FROM_EMAIL);
 assert.match(data.subject,/^\[TEST ONLY\]/);assert.match(data.text,/No customer registered/);
});
test('all commercial release flags, missing approvals, wrong identity, invalid mailbox and expired window fail closed',async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;throw Error('must not send');};
 for(const change of [{FOUNDER_ALERT_SCHEDULER_RELEASE_APPROVED:'true'},{FOUNDER_ALERT_RUNNER_ENABLED:'true'},{FOUNDER_ALERTS_ENABLED:'true'},{FOUNDER_ALERT_HISTORY_REPLAY_ENABLED:'true'},{FOUNDER_ALERT_TEST_APPROVED:'false'},{FOUNDER_ALERT_TEST_FREE_QUOTA_VERIFIED:'false'},{FOUNDER_ALERT_BRAND:'VEL'},{FOUNDER_ALERT_TO:'x\r\n@test.test'},{FOUNDER_ALERT_FROM:'OTHER <noreply@oppelenterprises.co.za>'},{REGISTRATION_FROM_EMAIL:'other@example.test'},{RESEND_API_KEY:''},{FOUNDER_ALERT_TEST_EXPIRES_UTC:'2026-12-10T09:00:00Z'},{FOUNDER_ALERT_TEST_EXPIRES_UTC:'2026-12-11T00:00:00Z'}]){
  assert.deepEqual(await testFounderAlertEmail({env:{...env,...change},clock:()=>now,fetchImpl}),{state:'test_not_authorized'});
 }
 assert.equal(calls,0);
});
test('provider rejection, redirects, absent message ID and network failure do not claim delivery',async()=>{
 for(const r of [new Response(null,{status:302}),new Response(null,{status:429}),new Response(null,{status:403}),new Response(null,{status:500}),Response.json({})]){
  assert.notEqual((await testFounderAlertEmail({env,clock:()=>now,fetchImpl:async()=>r})).state,'provider_accepted');
 }
 assert.equal((await testFounderAlertEmail({env,clock:()=>now,fetchImpl:async()=>{throw Error('offline');}})).state,'test_unconfirmed');
});
test('scheduler test action requires manual signed event, rejects recipient overrides, never runs normal cycle',async()=>{
 let sends=0,runs=0;
 const handler=createAlertSchedulerHandler({verify:async(auth,opts)=>auth==='Bearer manual'||(auth==='Bearer scheduled'&&opts?.requiredEvent===undefined),testEmail:async()=>{sends++;return {state:'provider_accepted'};},run:async()=>{runs++;throw Error('must not run');}});
 const req=(auth,data)=>new Request('https://kindelora.pages.dev/api/internal/founder-alert-scheduler',{method:'POST',headers:{authorization:auth,'content-type':'application/json'},body:JSON.stringify(data)});
 assert.equal((await handler({request:req('Bearer scheduled',{action:'test_email'}),env})).status,403);
 assert.equal((await handler({request:req('Bearer manual',{action:'test_email',recipient:'other@example.test'}),env})).status,400);
 const r=await handler({request:req('Bearer manual',{action:'test_email'}),env});
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,testAccepted:true});assert.equal(sends,1);assert.equal(runs,0);
});
