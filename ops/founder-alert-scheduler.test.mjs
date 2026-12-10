import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {verifyFounderAlertScheduler} from '../functions/_lib/founder-alert-scheduler-auth.mjs';
import {createAlertSchedulerHandler,onRequestPost,onRequestGet} from '../functions/api/internal/founder-alert-scheduler.js';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const now=Date.parse('2026-12-10T09:00:00Z'),sec=now/1000,repo='shaunoppel-byte/Kindelora-Platform';
const claims={iss:'https://token.actions.githubusercontent.com',aud:'kin-founder-alert-scheduler-v1',repository:repo,repository_id:'1445369496',repository_owner_id:'341908540',workflow_ref:repo+'/.github/workflows/founder-alert-scheduler.yml@refs/heads/main',ref:'refs/heads/main',ref_type:'branch',event_name:'schedule',sub:'repo:'+repo+':ref:refs/heads/main',runner_environment:'github-hosted',repository_visibility:'public',iat:sec-5,nbf:sec-5,exp:sec+295};
const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
function token(c={},h={}){
 const content=enc({alg:'RS256',kid:'fixture-key',...h})+'.'+enc({...claims,...c});
 return 'Bearer '+content+'.'+sign('RSA-SHA256',Buffer.from(content),privateKey).toString('base64url');
}
let fetches=0;
const opts={clock:()=>now,fetchImpl:async(url,opt)=>{fetches++;assert.equal(url,'https://token.actions.githubusercontent.com/.well-known/jwks');assert.equal(opt.redirect,'manual');return new Response(JSON.stringify({keys:[{...publicKey.export({format:'jwk'}),kid:'fixture-key',use:'sig',alg:'RS256'}]}));}};
test('signed dedicated schedule and dispatch accepted, payment workflow and push/PR rejected',async()=>{
 assert.equal(await verifyFounderAlertScheduler(token(),opts),true);
 assert.equal(await verifyFounderAlertScheduler(token({event_name:'workflow_dispatch'}),opts),true);
 assert.equal(await verifyFounderAlertScheduler(token({event_name:'workflow_dispatch'}),{...opts,requiredEvent:'workflow_dispatch'}),true);
 assert.equal(await verifyFounderAlertScheduler(token(),{...opts,requiredEvent:'workflow_dispatch'}),false);
 assert.equal(await verifyFounderAlertScheduler(token({sub:'repo:shaunoppel-byte@341908540/Kindelora-Platform@1445369496:ref:refs/heads/main'}),opts),true);
 for(const change of [{aud:'kin-trial-reconciliation-v1'},{workflow_ref:repo+'/.github/workflows/plus-trial-periodic-reconciliation.yml@refs/heads/main'},{event_name:'push'},{event_name:'pull_request'},{event_name:'pull_request_target'},{ref:'refs/heads/preview'},{repository_id:'1'},{repository_owner_id:'1'},{exp:sec},{iat:sec-601},{runner_environment:'self-hosted'}]){
  const before=fetches;assert.equal(await verifyFounderAlertScheduler(token(change),opts),false);assert.equal(fetches,before);
 }
});
test('tampered signature and attacker-provided key location rejected',async()=>{
 const parts=token().split('.');parts[2]='AAAA';
 assert.equal(await verifyFounderAlertScheduler(parts.join('.'),opts),false);
 assert.equal(await verifyFounderAlertScheduler(token({}, {jku:'https://example.invalid'}),opts),false);
 assert.equal(await verifyFounderAlertScheduler(token(),{...opts,fetchImpl:async()=>new Response(null,{status:302,headers:{Location:'https://example.invalid'}})}),false);
});
const endpoint='https://kindelora.pages.dev/api/internal/founder-alert-scheduler';
const req=(data,auth=token(),url=endpoint,type='application/json')=>new Request(url,{method:'POST',headers:{authorization:auth,'content-type':type},body:JSON.stringify(data)});
const enabled={FOUNDER_ALERT_SCHEDULER_RELEASE_APPROVED:'true',FOUNDER_ALERT_RUNNER_ENABLED:'true',FOUNDER_ALERTS_ENABLED:'true'};
test('real route rejects unsigned request and GET',async()=>{
 assert.equal((await onRequestPost({request:req({action:'cycle'},''),env:enabled})).status,403);
 assert.equal(onRequestGet().status,405);
});
test('signed probe never touches storage or sends; disabled cycle rejects',async()=>{
 let runs=0;const handler=createAlertSchedulerHandler({verify:a=>verifyFounderAlertScheduler(a,opts),run:async()=>{runs++;throw Error('must not run');}});
 const r=await handler({request:req({action:'probe'}),env:{}});
 assert.deepEqual(await r.json(),{ok:true,authenticated:true,enabled:false});
 assert.equal((await handler({request:req({action:'cycle'}),env:{...enabled,FOUNDER_ALERT_SCHEDULER_RELEASE_APPROVED:'false'}})).status,503);
 assert.equal(runs,0);
});
test('signed cycle accepts no caller-supplied recipient, event, date or payload',async()=>{
 let runs=0;const handler=createAlertSchedulerHandler({verify:a=>verifyFounderAlertScheduler(a,opts),run:async()=>{runs++;return {ok:true,scans:[{state:'caught_up'}]};}});
 for(const data of [{action:'cycle',recipient:'other@example.test'},{action:'cycle',sinceMs:0},{action:'send'},{action:'x'.repeat(200)}]){
  assert.ok([400,413].includes((await handler({request:req(data),env:enabled})).status));
 }
 assert.equal((await handler({request:req({action:'cycle'},token(),'https://example.invalid/internal'),env:enabled})).status,403);
 assert.equal((await handler({request:req({action:'cycle'},token(),endpoint,'text/plain'),env:enabled})).status,415);
 assert.equal(runs,0);
 const r=await handler({request:req({action:'cycle'}),env:enabled});
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,cycleCompleted:true,backlog:false});assert.equal(runs,1);
});
test('cycle failures return generic review status without payload or customer information',async()=>{
 const handler=createAlertSchedulerHandler({verify:a=>verifyFounderAlertScheduler(a,opts),run:async()=>({ok:false,reason:'private',scans:[{eventKey:'private'}]})});
 const r=await handler({request:req({action:'cycle'}),env:enabled});assert.equal(r.status,503);assert.deepEqual(await r.json(),{ok:false,reason:'cycle_review_required'});
});
