import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {verifyReconciliationRunner,inspectReconciliationRunner} from '../functions/_lib/plus-trial-live-runner-auth.mjs';
import {runTrialRecoveryStep,verifyStagedRecovery} from '../functions/_lib/plus-trial-live-periodic.mjs';
import {onRequestPost} from '../functions/api/payfast/trial-periodic-reconciliation.js';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const now=Date.parse('2026-12-06T20:20:00Z'),sec=now/1000,repo='shaunoppel-byte/Kindelora-Platform';
const claims={iss:'https://token.actions.githubusercontent.com',aud:'kin-trial-reconciliation-v1',repository:repo,repository_id:'1445369496',repository_owner_id:'341908540',workflow_ref:repo+'/.github/workflows/plus-trial-periodic-reconciliation.yml@refs/heads/main',ref:'refs/heads/main',ref_type:'branch',event_name:'schedule',sub:'repo:'+repo+':ref:refs/heads/main',runner_environment:'github-hosted',repository_visibility:'public',iat:sec-5,nbf:sec-5,exp:sec+295};
const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
function token(c={},h={}){
 const content=enc({alg:'RS256',kid:'fixture-key',...h})+'.'+enc({...claims,...c});
 return 'Bearer '+content+'.'+sign('RSA-SHA256',Buffer.from(content),privateKey).toString('base64url');
}
let fetches=0;
const opts={clock:()=>now,fetchImpl:async(url,opt)=>{fetches++;assert.equal(url,'https://token.actions.githubusercontent.com/.well-known/jwks');assert.equal(opt.redirect,'manual');assert.equal(Object.hasOwn(opt,'cache'),false);return new Response(JSON.stringify({keys:[{...publicKey.export({format:'jwk'}),kid:'fixture-key',use:'sig',alg:'RS256'}]}));}};
test('only signed exact repository main scheduler identity is accepted',async()=>{
 assert.equal(await verifyReconciliationRunner(token(),opts),true);
 const immutable='repo:shaunoppel-byte@341908540/Kindelora-Platform@1445369496:ref:refs/heads/main';
 assert.equal(await verifyReconciliationRunner(token({sub:immutable}),opts),true);
 assert.equal(await inspectReconciliationRunner(token({sub:immutable.replace('@1445369496','@1')}),opts),'subject');
 assert.equal(await inspectReconciliationRunner(token({sub:immutable,repository_owner_id:'1'}),opts),'repository_identity');
 assert.equal(await inspectReconciliationRunner(token({sub:immutable,event_name:'pull_request'}),opts),'event');
 assert.equal(await verifyReconciliationRunner(token({event_name:'workflow_dispatch'}),opts),true);
 assert.equal(await verifyReconciliationRunner(token({event_name:'push'}),opts),false);
 assert.equal(await verifyReconciliationRunner(token({event_name:'push'}),{...opts,allowPush:true}),true);
 assert.equal(await verifyReconciliationRunner(token({event_name:'pull_request'}),{...opts,allowPush:true}),false);
 for(const change of [{repository_id:'1'},{repository_owner_id:'1'},{repository:'other/repo'},{workflow_ref:repo+'/.github/workflows/other.yml@refs/heads/main'},{event_name:'pull_request'},{event_name:'pull_request_target'},{ref:'refs/heads/preview'},{aud:'other'},{iss:'https://example.invalid'},{exp:sec},{iat:sec-601},{nbf:sec+20},{runner_environment:'self-hosted'},{repository_visibility:'private'},{sub:'other'}]){
  const before=fetches;assert.equal(await verifyReconciliationRunner(token(change),opts),false);assert.equal(fetches,before);
 }
 assert.equal(await verifyReconciliationRunner(token({}, {alg:'none'}),opts),false);
 const parts=token().split('.');parts[2]='AAAA';assert.equal(await verifyReconciliationRunner(parts.join('.'),opts),false);
});
test('unsigned requests never invoke recovery; disabled recovery never touches storage',async()=>{
 const env={DB:{prepare(){throw Error('must not read');}}};
 assert.deepEqual(await runTrialRecoveryStep({env}),{ok:false,state:'disabled'});
 const request=new Request('https://kindelora.pages.dev/api/payfast/trial-periodic-reconciliation',{method:'POST',headers:{'content-type':'application/json'},body:'{"probe":true}'});
 assert.equal((await onRequestPost({request,env})).status,403);
});

test('Pages-compatible key fetch rejects redirect and network exceptions without following another URL',async()=>{
 let calls=0;
 assert.equal(await inspectReconciliationRunner(token(),{...opts,fetchImpl:async(url,opt)=>{calls++;assert.equal(url,'https://token.actions.githubusercontent.com/.well-known/jwks');assert.equal(opt.redirect,'manual');return new Response(null,{status:302,headers:{Location:'https://example.invalid'}});}}),'key_fetch');
 assert.equal(calls,1);
 assert.equal(await inspectReconciliationRunner(token(),{...opts,fetchImpl:async()=>{throw new TypeError('unsupported option');}}),'key_fetch_exception');
});

test('staged verification queries production candidate selection without processing any mandate',async()=>{
 const flags=['PAYFAST_TRIAL_LIVE_PERIODIC_RUNNER_ENABLED','PAYFAST_TRIAL_LIVE_RECONCILIATION_ENABLED','PAYFAST_TRIAL_LIVE_ITN_ENABLED','PAYFAST_TRIAL_LIVE_DB_IDENTITY_VERIFIED','PAYFAST_LIVE_ITN_ENABLED','PAYFAST_TRIAL_LIVE_CANCELLATION_ENABLED','PAYFAST_TRIAL_LIVE_SCHEDULE_VERIFICATION_ENABLED'];
 let count=0,candidate=null,reads=0;
 const DB={prepare(sql){reads++;if(sql==='SELECT COUNT(*) AS n FROM plus_trial_reservations')return {first:async()=>({n:count})};assert.match(sql,/SELECT t.reference FROM plus_trial_reservations/);return {bind(cursor){assert.equal(cursor,'');return {first:async()=>candidate};}};}};
 const env={...Object.fromEntries(flags.map(k=>[k,'true'])),DB,PAYFAST_SANDBOX_DB:{},PAYFAST_LIVE_MERCHANT_ID:'10000001',PAYFAST_SANDBOX_MERCHANT_ID:'10000000',PAYFAST_LIVE_PASSPHRASE:'fixture',PAYFAST_LIVE_ALLOWED_CIDRS:'192.0.2.1/32',PAYFAST_TRIAL_LIVE_VAULT_KEY:'ab'.repeat(32)};
 assert.deepEqual(await verifyStagedRecovery(env),{ok:true,emptyQueueVerified:true,runnerEnabled:true});
 assert.equal(reads,2);
 candidate={reference:'kin_live_trial_fixture'};assert.equal((await verifyStagedRecovery(env)).ok,false);
 count=1;assert.equal((await verifyStagedRecovery(env)).state,'live_trials_present');
 assert.equal((await verifyStagedRecovery({...env,KINDELORA_LIVE_TRIAL_CHECKOUT_RELEASE_APPROVED:'true'})).state,'customer_release_enabled');
});

test('live history diagnostic is bounded, read-only and never attests timezone or settlement',async()=>{
 const {probeLiveHistory}=await import('../functions/_lib/plus-trial-live-history-probe.mjs');
 const env={PAYFAST_TRIAL_LIVE_DB_IDENTITY_VERIFIED:'true',PAYFAST_TRIAL_LIVE_PERIODIC_RUNNER_ENABLED:'true',PAYFAST_LIVE_MERCHANT_ID:'10000001',PAYFAST_SANDBOX_MERCHANT_ID:'10000000',PAYFAST_LIVE_PASSPHRASE:'fixture',DB:{prepare(){throw Error('must never access storage');}}};
 const clock=()=>Date.parse('2026-12-06T22:30:00Z');
 const header='Date,Type,Sign,Currency,Gross,M Payment ID,PF Payment ID';
 let calls=0;
 const fetchImpl=async(url,opt)=>{
  calls++;assert.equal(url,'https://api.payfast.co.za/transactions/history/daily?date=2026-12-07&limit=1&offset=0');
  assert.equal(opt.method,'GET');assert.equal(opt.redirect,'manual');assert.equal(Object.hasOwn(opt,'cache'),false);assert.equal(opt.headers.signature,createHash('md5').update('date=2026-12-07&limit=1&merchant-id=10000001&offset=0&passphrase=fixture&timestamp=2026-12-06T22%3A30%3A00%2B00%3A00&version=v1').digest('hex'));
  return new Response(JSON.stringify({response:header}));
 };
 assert.deepEqual(await probeLiveHistory({env,clock,fetchImpl}),{ok:true,historyEndpointVerified:true,historyResource:'daily',historyShapeVerified:true,timezoneVerified:false,trialSettlementVerified:false});
 assert.equal(calls,1);
 for(const change of [{KINDELORA_LIVE_TRIAL_CHECKOUT_RELEASE_APPROVED:'true'},{KINDELORA_LIVE_TRIAL_ACCESS_RELEASE_APPROVED:'true'},{PAYFAST_TRIAL_LIVE_PERIODIC_RUNNER_ENABLED:'false'},{PAYFAST_LIVE_MERCHANT_ID:'10000000'}]){
  assert.equal((await probeLiveHistory({env:{...env,...change},clock,fetchImpl})).ok,false);
 }
 assert.equal(calls,1);
 assert.equal((await probeLiveHistory({env,clock,fetchImpl:async()=>new Response('private provider details',{status:401})})).state,'history_provider_http_401');
 for(const response of [new Response(null,{status:302,headers:{Location:'https://example.invalid'}}),new Response(JSON.stringify({response:'unexpected'})),new Response('x'.repeat(32769)),new Response(JSON.stringify({response:header+'\n2026-12-07 01:00:00,FUNDS_RECEIVED,CREDIT,ZAR,1.00,a,1\n2026-12-07 01:00:01,FUNDS_RECEIVED,CREDIT,ZAR,1.00,b,2'}))]){
  assert.equal((await probeLiveHistory({env,clock,fetchImpl:async()=>response})).ok,false);
 }
 const request=new Request('https://kindelora.pages.dev/api/payfast/trial-periodic-reconciliation',{method:'POST',headers:{'content-type':'application/json'},body:'{"historyProbe":true}'});
 assert.equal((await onRequestPost({request,env})).status,403);
});

test('history 403 triggers only one signed read-only ping and never passes the history gate',async()=>{
 const {probeLiveHistory}=await import('../functions/_lib/plus-trial-live-history-probe.mjs');
 const env={PAYFAST_TRIAL_LIVE_DB_IDENTITY_VERIFIED:'true',PAYFAST_TRIAL_LIVE_PERIODIC_RUNNER_ENABLED:'true',PAYFAST_LIVE_MERCHANT_ID:'10000001',PAYFAST_SANDBOX_MERCHANT_ID:'10000000',PAYFAST_LIVE_PASSPHRASE:'fixture'};
 const clock=()=>Date.parse('2026-12-06T22:30:00Z');
 for(const [status,body,state] of [[200,'"Payfast API"','history_403_ping_ok'],[403,'private','history_403_ping_403_other'],[200,'unexpected','history_403_ping_200_other'],[200,'x'.repeat(257),'history_403_ping_oversized'],[302,'','history_403_ping_redirect']]){
  let calls=0;
  const result=await probeLiveHistory({env,clock,fetchImpl:async(url,opt)=>{
   calls++;assert.equal(opt.method,'GET');assert.equal(opt.redirect,'manual');
   if(calls===1){assert.match(url,/transactions\/history\/daily\?/);return new Response('private',{status:403});}
   assert.equal(url,'https://api.payfast.co.za/ping');
   assert.equal(opt.headers.signature,createHash('md5').update('merchant-id=10000001&passphrase=fixture&timestamp=2026-12-06T22%3A30%3A00%2B00%3A00&version=v1').digest('hex'));
   return new Response(body,{status});
  }});
  assert.deepEqual(result,{ok:false,state,historyDenialType:'other'});assert.equal(calls,2);
 }
});

test('provider edge denial categories are fixed and never contain response data',async()=>{
 const {probeLiveHistory}=await import('../functions/_lib/plus-trial-live-history-probe.mjs');
 const env={PAYFAST_TRIAL_LIVE_DB_IDENTITY_VERIFIED:'true',PAYFAST_TRIAL_LIVE_PERIODIC_RUNNER_ENABLED:'true',PAYFAST_LIVE_MERCHANT_ID:'10000001',PAYFAST_SANDBOX_MERCHANT_ID:'10000000',PAYFAST_LIVE_PASSPHRASE:'fixture'};
 let calls=0;
 const r=await probeLiveHistory({env,fetchImpl:async()=>++calls===1?new Response('private',{status:403,headers:{'cf-mitigated':'challenge','content-type':'text/html'}}):new Response('private',{status:403,headers:{'content-type':'application/json'}})});
 assert.deepEqual(r,{ok:false,state:'history_403_ping_403_json',historyDenialType:'challenge'});
 assert.equal(calls,2);
});
