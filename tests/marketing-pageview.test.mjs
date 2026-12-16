import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMarketingMetrics,eligible,preferenceKey,readPreference} from '../assets/js/intro-analytics-consent.mjs';
import {reserveMarketingPoint} from '../functions/_lib/marketing-admission.mjs';
import {onRequest} from '../functions/api/public/marketing-pageview.js';
import {marketingQuery,marketingReport} from '../functions/api/member/_marketing-counts.mjs';
const base={origin:'https://kindelora.pages.dev',pathname:'/introducing-kindelora',search:'',hash:''};
const request=(options={})=>new Request(options.url??base.origin+'/api/public/marketing-pageview',{method:options.method??'POST',headers:{Origin:base.origin,'Sec-Fetch-Site':'same-origin','X-KIN-Marketing-Consent':'v2',...options.headers},...(options.body!==undefined?{body:options.body}:{})});
const verdict=(status=204,marker='reserved-v1')=>new Response(null,{status,headers:{'Cache-Control':'no-store','X-KIN-Admission':marker}});
const env=(writes,enabled='true')=>({KIN_MARKETING_METRICS_ENABLED:enabled,KIN_MARKETING_ADMISSION_VERIFIED:'true',KIN_MARKETING_ADMISSION:{fetch:async()=>verdict()},KIN_MARKETING_METRICS:{writeDataPoint:r=>writes.push(r)}});
test('only exact marketing URLs, not home, protected routes, previews or query and fragment',()=>{
 assert.equal(eligible(base),true);assert.equal(eligible({...base,pathname:'/introducing-kindelora.html'}),true);
 for(const pathname of ['/','/index.html','/finance','/wellbeing/reflect','/plus-checkout','/account','/introducing-kindelora/'])assert.equal(eligible({...base,pathname}),false);
 for(const args of [{search:'?email=private'},{hash:'#private'},{origin:'https://preview.kindelora.pages.dev'}])assert.equal(eligible({...base,...args}),false);
});
test('old consent never transfers to new measurement provider/purpose',()=>{
 assert.notEqual(preferenceKey,'kin-intro-analytics-preference-v1');
 assert.notEqual(preferenceKey,'kin_public_analytics_preference_v1');
 assert.equal(readPreference({getItem:key=>key==='kin-intro-analytics-preference-v1'?'granted':null}),'unknown');
});
test('only explicit consent, exactly one attempt per document, no duplicate refresh or replay',async()=>{
 let consent='unknown',calls=0;const metrics=createMarketingMetrics({location:base,readConsent:()=>consent,send:async()=>{calls++;return true;}});
 await metrics.refresh();consent='denied';await metrics.refresh();assert.equal(calls,0);
 consent='granted';assert.equal(await metrics.refresh(),true);assert.equal(await metrics.refresh(),false);
 consent='denied';await metrics.refresh();consent='granted';await metrics.refresh();assert.equal(calls,1);
});
test('cross-tab withdrawal aborts pending attempt and does not retry it',async()=>{
 let consent='granted',signal,calls=0,resolve;
 const metrics=createMarketingMetrics({location:base,readConsent:()=>consent,send:s=>{signal=s;calls++;return new Promise(r=>resolve=r);}});
 const pending=metrics.refresh();consent='denied';await metrics.refresh();assert.equal(signal.aborted,true);
 resolve(true);assert.equal(await pending,false);consent='granted';await metrics.refresh();assert.equal(calls,1);
});
test('offline, storage denial, navigation hash and transport errors fail closed',async()=>{
 let calls=0;for(const args of [{online:()=>false},{readConsent:()=>undefined},{location:{...base,hash:'#sensitive'}}]){
 const metrics=createMarketingMetrics({location:base,readConsent:()=> 'granted',send:async()=>{calls++;return true;},...args});
 assert.equal(await metrics.refresh(),false);
 }assert.equal(calls,0);
 const bad=createMarketingMetrics({location:base,readConsent:()=> 'granted',send:async()=>{calls++;throw Error();}});
 assert.equal(await bad.refresh(),false);assert.equal(await bad.refresh(),false);assert.equal(calls,1);
});
test('public writer requires approved gate, fixed data point and no body, referrer, cookies or identity',async()=>{
 const writes=[];
 assert.equal((await onRequest({request:request(),env:{}})).status,503);
 assert.equal((await onRequest({request:request(),env:env(writes,'false')})).status,503);
 const response=await onRequest({request:request(),env:env(writes)});
 assert.equal(response.status,204);assert.match(response.headers.get('Cache-Control'),/no-store/);
 assert.deepEqual(writes,[{indexes:['KIN'],blobs:['public-introduction','consented-pageview-v2'],doubles:[1]}]);
});
test('wrong method, origin, metadata, consent, routes and unwanted request data rejected without writes',async()=>{
 const writes=[];
 for(const options of [{method:'GET'},{method:'PUT'},{headers:{Origin:'https://other.example'}},{headers:{'Sec-Fetch-Site':'cross-site'}},{headers:{'X-KIN-Marketing-Consent':'v1'}},{headers:{Referer:base.origin+'/wellbeing/reflect'}},{headers:{Cookie:'session=synthetic'}},{headers:{Authorization:'Bearer synthetic'}},{body:'id=synthetic'},{url:'https://preview.kindelora.pages.dev/api/public/marketing-pageview'},{url:base.origin+'/api/public/marketing-pageview?private=true'},{url:base.origin+'/api/public/other'}]){
  assert.ok([403,405].includes((await onRequest({request:request(options),env:env(writes)})).status),JSON.stringify(options));
 }assert.deepEqual(writes,[]);
});
test('provider exception yields unavailable, not a successful write acknowledgement',async()=>{
 assert.equal((await onRequest({request:request(),env:{...env([]),KIN_MARKETING_METRICS:{writeDataPoint(){throw Error();}}}})).status,503);
});
const from='2026-12-01T00:00:00.000Z',asOf='2026-12-16T09:00:00.000Z',verifiedSince='2026-12-16T08:00:00.000Z';
test('query clips to verified coverage and retention, uses fixed dataset and weighted counts',()=>{
 const q=marketingQuery({from,asOf,verifiedSince});assert.equal(q.observedFrom,verifiedSince);
 assert.match(q.sql,/SUM\(_sample_interval\)/);assert.match(q.sql,/FROM kin_marketing_pageviews_v1/);assert.match(q.sql,/LIMIT 90 FORMAT JSON$/);
 assert.throws(()=>marketingQuery({from:"2026-12-01' OR 1=1 --",asOf,verifiedSince}));
 assert.throws(()=>marketingQuery({from,asOf,verifiedSince:'2026-12-17T00:00:00.000Z'}));
});
test('weighted estimate is separately labeled and never reported as visits; missing or malformed observations fail',()=>{
 const options={from,asOf,observedFrom:verifiedSince,period:'month'};
 const report=marketingReport({data:[{day:'2026-12-16',estimate:'3'}]},options);
 assert.equal(report.estimatedPageviews,3);assert.equal(report.visits,null);assert.equal(report.partialCoverage,true);
 for(const data of [[],[{day:'2026-12-16',estimate:0}],[{day:'2026-12-15',estimate:2}],[{day:'2026-12-16',estimate:'bad'}],[{day:'2026-12-16',estimate:1},{day:'2026-12-16',estimate:1}]])assert.throws(()=>marketingReport({data},options));
});

test('actual provider response format parses a string UInt64 weighted aggregate, without assigning visits',()=>{
 const options={from,asOf,observedFrom:verifiedSince,period:'month'};
 const result={meta:[{name:'day',type:'Date'},{name:'estimate',type:'UInt64'}],data:[{day:'2026-12-16',estimate:'4'}],rows:1,rows_before_limit_at_least:1};
 const report=marketingReport(result,options);
 assert.equal(report.estimatedPageviews,4);assert.equal(report.visits,null);
 for(const invalid of [{...result,rows:0},{...result,rows:'1'},{...result,rows_before_limit_at_least:2}])assert.throws(()=>marketingReport(invalid,options));
});
test('impossible calendar dates cannot appear in otherwise valid observed intervals',()=>{
 const options={from:'2026-11-30T00:00:00.000Z',observedFrom:'2026-11-30T00:00:00.000Z',asOf:'2026-12-02T00:00:00.000Z',period:'week'};
 assert.throws(()=>marketingReport({data:[{day:'2026-11-31',estimate:'4'}]},options));
 assert.equal(marketingReport({data:[{day:'2026-12-01',estimate:'4'}]},options).estimatedPageviews,4);
});

test('collection flag alone, binding alone or unverified admission can never write',async()=>{
 const writes=[];
 for(const e of [{...env(writes),KIN_MARKETING_ADMISSION_VERIFIED:undefined},{...env(writes),KIN_MARKETING_ADMISSION_VERIFIED:'false'},{...env(writes),KIN_MARKETING_ADMISSION:undefined},{...env(writes),KIN_MARKETING_ADMISSION:{}}]){
  assert.equal((await onRequest({request:request(),env:e})).status,503);
 }
 assert.deepEqual(writes,[]);
});
test('private binding receives fixed anonymous reservation only, exactly once per accepted request',async()=>{
 const writes=[],requests=[];
 const e={...env(writes),KIN_MARKETING_ADMISSION:{fetch:async r=>{requests.push(r);return verdict();}}};
 assert.equal((await onRequest({request:request({headers:{'User-Agent':'not-forwarded','CF-Connecting-IP':'192.0.2.1','X-Test-Identifier':'not-forwarded'}}),env:e})).status,204);
 assert.equal(requests.length,1);const r=requests[0];
 assert.equal(r.url,'https://kin-marketing-admission.internal/v1/reserve');assert.equal(r.method,'POST');
 assert.deepEqual([...r.headers.entries()],[['x-kin-admission-protocol','reserve-v1']]);
 assert.equal(r.body,null);assert.equal(r.credentials,'omit');assert.equal(r.referrerPolicy,'no-referrer');assert.equal(r.redirect,'error');assert.equal(r.cache,'no-store');
 assert.equal(writes.length,1);
});
test('malformed, cached, redirect, denied and failed admission responses fail closed',async()=>{
 const writes=[];
 for(const r of [null,{},new Response(null,{status:204}),verdict(204,'wrong'),new Response('unexpected',{status:200}),verdict(429,'wrong'),verdict(503,'reserved-v1'),new Response(null,{status:302,headers:{Location:'https://example.invalid'}})]){
  const e={...env(writes),KIN_MARKETING_ADMISSION:{fetch:async()=>r}};
  assert.equal((await onRequest({request:request(),env:e})).status,503);
 }
 const denied={...env(writes),KIN_MARKETING_ADMISSION:{fetch:async()=>verdict(429,'limited-v1')}};
 assert.equal((await onRequest({request:request(),env:denied})).status,429);
 const failure={...env(writes),KIN_MARKETING_ADMISSION:{fetch:async()=>{throw Error('unavailable');}}};
 assert.equal((await onRequest({request:request(),env:failure})).status,503);
 assert.deepEqual(writes,[]);
});
test('timeout aborts the private reservation, does not retry or permit late acknowledgement',async()=>{
 let calls=0,signal;
 const e={...env([]),KIN_MARKETING_ADMISSION:{fetch:async r=>{calls++;signal=r.signal;return new Promise(resolve=>setTimeout(()=>resolve(verdict()),40));}}};
 assert.equal(await reserveMarketingPoint(e,5),503);assert.equal(calls,1);assert.equal(signal.aborted,true);
});
test('invalid requests have no admission call; accepted but failed provider consumes one reservation without retry',async()=>{
 let calls=0,attempts=0;
 const e={...env([]),KIN_MARKETING_ADMISSION:{fetch:async()=>{calls++;return verdict();}},KIN_MARKETING_METRICS:{writeDataPoint(){attempts++;throw Error();}}};
 assert.equal((await onRequest({request:request({headers:{Cookie:'synthetic'}}),env:e})).status,403);assert.equal(calls,0);
 assert.equal((await onRequest({request:request(),env:e})).status,503);
 assert.equal(calls,1);assert.equal(attempts,1);
});
test('owner-only report cannot use marketing dataset without verified admission; RUM path unaffected',async()=>{
 const {onRequestGet}=await import('../functions/api/member/executive-traffic.js');
 const oldFetch=globalThis.fetch;let upstream=0,reserves=0;
 const now=new Date(),today=now.toISOString().slice(0,10);
 const owner='synthetic-owner';
 const available={...env([]),KIN_MARKETING_METRICS_REPORT_ENABLED:'true',KIN_MARKETING_METRICS_VERIFIED_SINCE:new Date(now-86400000).toISOString(),FINANCE_CF_ANALYTICS_TOKEN:'synthetic-only',FINANCE_CF_ACCOUNT_ID:'a'.repeat(32),FINANCE_CF_KIN_SITE_TAG:'synthetic-site',FINANCE_OWNER_MEMBER_ID:owner,MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'x'.repeat(32),DB:{prepare(){return {bind(){return {first:async()=>({id:owner})};}};}},KIN_MARKETING_ADMISSION:{fetch:async()=>{reserves++;return verdict();}}};
 const req=(query,cookie=true)=>new Request('https://kindelora.pages.dev/api/member/executive-traffic?'+query,{headers:cookie?{cookie:'kindelora_session='+'a'.repeat(64)}:{}});
 try{
  globalThis.fetch=async(url)=>{upstream++;assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');return Response.json({data:{viewer:{accounts:[{rumPageloadEventsAdaptiveGroups:[{dimensions:{date:today},sum:{visits:1},count:2}]}]}}});};
  const disabled={...available,KIN_MARKETING_ADMISSION_VERIFIED:'false'};
  assert.equal((await onRequestGet({request:req('source=marketing'),env:disabled})).status,503);
  assert.equal((await onRequestGet({request:req('source=marketing',false),env:available})).status,401);
  assert.equal((await onRequestGet({request:req('source=marketing&brand=SMV'),env:available})).status,400);
  assert.equal(upstream,0);assert.equal(reserves,0);
  const rum=await onRequestGet({request:req('source=rum'),env:disabled});assert.equal(rum.status,200);
  const body=await rum.json();assert.equal(body.source,'cloudflare_web_analytics');assert.equal(body.visits,1);assert.equal(upstream,1);assert.equal(reserves,0);
 }finally{globalThis.fetch=oldFetch;}
});
