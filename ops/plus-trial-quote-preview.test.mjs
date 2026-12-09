import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {previewTrialQuote} from '../functions/_lib/plus-trial-quote-preview.mjs';
import {onRequestGet,onRequest} from '../functions/api/member/trial-quote.js';
const nowMs=Date.parse('2026-12-06T10:00:00Z');
const fxEndpoint='https://api.frankfurter.dev/v1/latest?base=USD&symbols=ZAR';
const fetchImpl=async()=>new Response(JSON.stringify({amount:1,base:'USD',date:'2026-12-04',rates:{ZAR:18}}),{headers:{'content-type':'application/json'}});
const base={memberId:'member-preview-123',reference:'trialfx_test123',nowMs,fxEndpoint,fetchImpl};
for(const [plan,price,freq] of [['monthly',899,'3'],['annual',8999,'6']])test(plan+' uses exact server quote for both choices without payment',async()=>{
 const d=await previewTrialQuote({...base,plan});
 assert.equal(d.ok,true);assert.equal(d.previewOnly,true);assert.equal(d.authorizesPayment,false);assert.equal(d.trialCheckoutReady,false);
 assert.equal(d.usdMinor,price);assert.equal(d.currency,'ZAR');assert.equal(d.immediate.initialMinor,price*18);assert.equal(d.immediate.recurringMinor,price*18);
 assert.equal(d.trial.initialMinor,0);assert.equal(d.trial.recurringMinor,price*18);assert.equal(d.trial.frequency,freq);assert.equal(d.trial.trialDays,7);
 assert.equal(d.trial.billingDate,null);assert.equal(d.expiresAtMs,nowMs+600000);assert.equal(d.terms.advanceNoticeDays,7);assert.equal(d.redirect,undefined);
});
test('stale or rejected FX is unavailable',async()=>{
 for(const bad of [async()=>new Response('{}',{status:403}),async()=>new Response(JSON.stringify({amount:1,base:'USD',date:'2025-01-01',rates:{ZAR:18}}),{headers:{'content-type':'application/json'}})]){
  assert.deepEqual(await previewTrialQuote({...base,plan:'monthly',fetchImpl:bad}),{ok:false,reason:'quote_unavailable'});
 }
});
test('invalid plans and member identity fail before external request',async()=>{
 const never=()=>{throw Error('unexpected network')};
 assert.equal((await previewTrialQuote({...base,plan:'weekly',fetchImpl:never})).reason,'invalid_request');
 assert.equal((await previewTrialQuote({...base,plan:'monthly',memberId:'x',fetchImpl:never})).reason,'invalid_request');
});
const request=(query='capability=1',cookie=true)=>new Request('https://kindelora.pages.dev/api/member/trial-quote?'+query,{headers:cookie?{cookie:'kindelora_session='+'b'.repeat(64)}:{}});
function env(id='owner-preview-123'){
 return {MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'p'.repeat(40),KINDELORA_TRIAL_QUOTE_PREVIEW_ENABLED:'true',FINANCE_OWNER_MEMBER_ID:'owner-preview-123',DB:{prepare(sql){assert.match(sql,/SELECT/);return {bind(){return {async first(){return {id,email_verified_at:'2026-12-01'}}}}}}}};
}
test('owner capability only and no production readiness claim',async()=>{
 const r=await onRequestGet({request:request(),env:env()});
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.deepEqual(await r.json(),{ok:true,previewOnly:true,trialCheckoutReady:false});
});
test('disabled, anonymous, other member and other origin cannot reveal preview',async()=>{
 for(const args of [{request:request(),env:{...env(),KINDELORA_TRIAL_QUOTE_PREVIEW_ENABLED:'false'}},{request:request('capability=1',false),env:env()},{request:request(),env:env('other-preview-123')},{request:new Request('https://other.example/api/member/trial-quote?capability=1'),env:env()}]){
  assert.equal((await onRequestGet(args)).status,404);
 }
});
test('owner cannot submit price, unexpected or duplicate parameters',async()=>{
 for(const query of ['plan=monthly&amount=0','plan=monthly&plan=annual','plan=weekly','capability=2']){
  assert.equal((await onRequestGet({request:request(query),env:env()})).status,400);
 }
 assert.equal(onRequest().status,405);
});
test('checkout contains hidden private comparison and original payment handler remains separate',async()=>{
 const [html,checkout,preview,sw]=await Promise.all(['plus-checkout.html','plus-checkout.js','plus-trial-preview.js','sw.js'].map(x=>readFile(new URL('../'+x,import.meta.url),'utf8')));
 assert.match(html,/id="trial-owner-preview" hidden/);assert.doesNotMatch(html,/Private owner preview|free-trial option is not yet available|Read-only comparison|7 days FREE/);assert.match(preview,/7 days FREE/);assert.match(preview,/Subscribe now/);assert.ok(preview.indexOf("d.trialCheckoutReady!==false")<preview.indexOf("panel.innerHTML"));assert.match(html,/plus-checkout\.js\?v=20261129-recovery/);
 assert.match(checkout,/JSON\.stringify\(\{plan:selected\}\)/);
 assert.match(preview,/\/api\/member\/trial-quote/);assert.doesNotMatch(preview,/method:\s*['"]POST|form\.submit|merchant_key/);
 assert.match(sw,/url\.pathname\.startsWith\("\/api\/"\)/);
});
