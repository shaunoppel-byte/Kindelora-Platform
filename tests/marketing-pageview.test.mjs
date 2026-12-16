import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createMarketingMetrics,eligible,preferenceKey,readPreference} from '../assets/js/intro-analytics-consent.mjs';
import {onRequest} from '../functions/api/public/marketing-pageview.js';
import {marketingQuery,marketingReport} from '../functions/api/member/_marketing-counts.mjs';
const base={origin:'https://kindelora.pages.dev',pathname:'/introducing-kindelora',search:'',hash:''};
const request=(options={})=>new Request(options.url??base.origin+'/api/public/marketing-pageview',{method:options.method??'POST',headers:{Origin:base.origin,'Sec-Fetch-Site':'same-origin','X-KIN-Marketing-Consent':'v2',...options.headers},...(options.body!==undefined?{body:options.body}:{})});
const env=(writes,enabled='true')=>({KIN_MARKETING_METRICS_ENABLED:enabled,KIN_MARKETING_METRICS:{writeDataPoint:r=>writes.push(r)}});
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
 assert.equal((await onRequest({request:request(),env:{KIN_MARKETING_METRICS_ENABLED:'true',KIN_MARKETING_METRICS:{writeDataPoint(){throw Error();}}}})).status,503);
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
