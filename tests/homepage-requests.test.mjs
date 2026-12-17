import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {homepageRequestQuery,homepageRequestReport,readHomepageRequests} from '../functions/api/member/_homepage-requests.mjs';
import {onRequestGet} from '../functions/api/member/executive-traffic.js';
const now=new Date('2026-12-16T17:55:20.456Z'),verifiedSince='2026-11-27T00:00:00.000Z';
const windowFor=(period='launch',date=now,since=verifiedSince)=>homepageRequestQuery({period,now:date,verifiedSince:since});
const meta=[{name:'day',type:'Date'},{name:'records',type:'Int64'},{name:'estimatedSuccessfulHomepageRequests',type:'Int64'}];
const fixture=(rows=[{day:'2026-11-27',records:'7',estimatedSuccessfulHomepageRequests:'11'},{day:'2026-12-16',records:'4',estimatedSuccessfulHomepageRequests:'6'}])=>({meta,data:rows,rows:rows.length,rows_before_limit_at_least:rows.length});
const cfg={FINANCE_KIN_HOMEPAGE_REQUESTS_ENABLED:'true',FINANCE_KIN_HOMEPAGE_REQUESTS_VERIFIED_SINCE:verifiedSince,FINANCE_CF_ACCOUNT_ID:'a'.repeat(32),FINANCE_CF_ANALYTICS_TOKEN:'synthetic-token'};
test('fixed host, root path, HTTP 200, weighted sample count; no raw identifiers, safe UTC interval',()=>{
 const w=windowFor();assert.equal(w.from,verifiedSince);assert.equal(w.observedFrom,verifiedSince);assert.equal(w.asOf,'2026-12-16T17:55:20.000Z');
 assert.match(w.sql,/FROM events\.httpRequests WHERE clientRequestHttpHost = 'kindelora\.pages\.dev' AND clientRequestPath = '\/' AND edgeResponseStatus = 200/);
 assert.match(w.sql,/sum\(sampleInterval\)/);assert.match(w.sql,/GROUP BY day ORDER BY day LIMIT 100 FORMAT JSON$/);
 assert.doesNotMatch(w.sql,/clientIP|referer|userAgent|cookie|SELECT \*/i);
 for(const [period,since] of [["launch' OR 1=1",verifiedSince],['launch',"2026-11-27' OR 1=1"],['launch','2026-11-26T23:59:59.000Z'],['launch','2026-12-17T00:00:00.000Z']])assert.throws(()=>windowFor(period,now,since));
});
test('bounded 30-day query, long since-launch keeps requested period but marks partial coverage',()=>{
 const w=windowFor('launch',new Date('2027-04-01T12:30:20Z'));
 assert.equal(w.from,verifiedSince);assert.equal(w.observedFrom,'2027-03-02T12:30:20.000Z');
 assert.equal(Date.parse(w.asOf)-Date.parse(w.observedFrom),30*86400000);
 const report=homepageRequestReport(fixture([{day:'2027-03-02',records:'2',estimatedSuccessfulHomepageRequests:'6'}]),w);
 assert.equal(report.partialCoverage,true);assert.equal(report.period,'launch');
});
test('actual provider grouped response shape: safe synthetic daily reconciliation and explicit non-visitor semantics',()=>{
 const report=homepageRequestReport(fixture(),windowFor());
 assert.equal(report.estimatedSuccessfulHomepageRequests,17);assert.equal(report.sampledRecords,11);
 assert.deepEqual(report.daily.map(r=>r.date),['2026-11-27','2026-12-16']);assert.equal(report.observedRecordsOnly,true);
 assert.equal(report.visits,null);assert.equal(report.pageviews,null);assert.equal(report.uniqueVisitors,null);assert.equal(report.partialCoverage,false);
});
test('empty, invalid counts, unsafe integers, duplicate or missing metadata, out-of-range and truncated responses fail closed',()=>{
 const badRows=[
 [],[{day:'2026-11-27',records:0,estimatedSuccessfulHomepageRequests:1}],
 [{day:'2026-11-27',records:'2',estimatedSuccessfulHomepageRequests:'1'}],
 [{day:'2026-11-27',records:'1',estimatedSuccessfulHomepageRequests:'9007199254740992'}],
 [{day:'2026-11-31',records:'1',estimatedSuccessfulHomepageRequests:'1'}],
 [{day:'2026-11-26',records:'1',estimatedSuccessfulHomepageRequests:'1'}],
 [{day:'2026-12-17',records:'1',estimatedSuccessfulHomepageRequests:'1'}],
 [{day:'2026-12-01',records:'1',estimatedSuccessfulHomepageRequests:'1'},{day:'2026-12-01',records:'2',estimatedSuccessfulHomepageRequests:'2'}],
 [{day:'2026-12-02',records:'1',estimatedSuccessfulHomepageRequests:'1'},{day:'2026-12-01',records:'1',estimatedSuccessfulHomepageRequests:'1'}],
 [{day:'2026-12-01',records:'9007199254740991',estimatedSuccessfulHomepageRequests:'9007199254740991'},{day:'2026-12-02',records:'1',estimatedSuccessfulHomepageRequests:'1'}]
 ];
 for(const rows of badRows)assert.throws(()=>homepageRequestReport(fixture(rows),windowFor()),JSON.stringify(rows));
 for(const response of [{...fixture(),rows:1},{...fixture(),rows_before_limit_at_least:3},{...fixture(),meta:[]},{...fixture(),errors:[{}]}])assert.throws(()=>homepageRequestReport(response,windowFor()));
});
test('midnight exclusive bound rejects next-day rows',()=>{
 const w=windowFor('launch',new Date('2026-12-16T00:00:00Z'));
 assert.throws(()=>homepageRequestReport(fixture([{day:'2026-12-16',records:1,estimatedSuccessfulHomepageRequests:1}]),w));
});
test('provider read is explicit, single bounded GET, only fixed SQL and server token',async()=>{
 let calls=0;
 for(const e of [{...cfg,FINANCE_KIN_HOMEPAGE_REQUESTS_ENABLED:undefined},{...cfg,FINANCE_CF_ACCOUNT_ID:'wrong'}, {...cfg,FINANCE_KIN_HOMEPAGE_REQUESTS_VERIFIED_SINCE:undefined}]){
  await assert.rejects(readHomepageRequests(e,{period:'launch',now},async()=>{calls++;throw Error('unexpected')}));
 }
 assert.equal(calls,0);
 const d=await readHomepageRequests(cfg,{period:'launch',now},async(url,options)=>{
  calls++;const u=new URL(url);assert.equal(u.origin,'https://api.cloudflare.com');assert.equal(u.pathname,'/client/v4/accounts/'+'a'.repeat(32)+'/analytics/sql');
  assert.deepEqual([...u.searchParams.keys()],['query']);assert.equal(u.searchParams.get('query'),windowFor().sql);
  assert.equal(options.method,'GET');assert.equal(options.headers.Authorization,'Bearer synthetic-token');assert.equal(options.redirect,'error');assert.equal(options.cache,'no-store');assert.ok(options.signal);
  return Response.json(fixture());
 });
 assert.equal(calls,1);assert.equal(d.estimatedSuccessfulHomepageRequests,17);
 await assert.rejects(readHomepageRequests(cfg,{period:'launch',now},async()=>new Response('unavailable',{status:403})));
});
const req=(params='',cookie=true,origin='https://kindelora.pages.dev')=>new Request(origin+'/api/member/executive-traffic?'+params,{headers:cookie?{cookie:'kindelora_session='+'a'.repeat(64)}:{}});
const auth=(id='synthetic-owner')=>({...cfg,FINANCE_OWNER_MEMBER_ID:'synthetic-owner',MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'x'.repeat(32),DB:{prepare(){return {bind(){return {first:async()=>({id})};}};}}});
test('owner-only handler: guest, non-owner, other brand, preview, bad period and disabled source cannot call provider',async()=>{
 const old=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;throw Error('unexpected');};
 try{
  const query='source=homepage-requests&period=launch';
  for(const [request,env,status] of [[req(query,false),auth(),401],[req(query),auth('synthetic-other'),403],[req(query+'&brand=SMV'),auth(),400],[req(query,true,'https://example.kindelora.pages.dev'),auth(),503],[req('source=homepage-requests&period=invalid'),auth(),400],[req(query),{...auth(),FINANCE_KIN_HOMEPAGE_REQUESTS_ENABLED:'false'},503]]){
   const r=await onRequestGet({request,env});assert.equal(r.status,status);assert.match(r.headers.get('cache-control'),/no-store/);
  }
  assert.equal(calls,0);
 }finally{globalThis.fetch=old;}
});
test('authorised canonical route reports independent metric, not a marketing admission call or visitor total',async()=>{
 const old=globalThis.fetch;let calls=0;
 const day=new Date(Date.now()-86400000).toISOString().slice(0,10);
 globalThis.fetch=async(url)=>{calls++;assert.match(String(url),/\/analytics\/sql\?query=/);return Response.json(fixture([{day,records:'1',estimatedSuccessfulHomepageRequests:'2'}]));};
 try{
  const r=await onRequestGet({request:req('source=homepage-requests&period=week'),env:{...auth(),KIN_MARKETING_ADMISSION:{fetch(){throw Error('not called')}}}});
  assert.equal(r.status,200);const d=await r.json();assert.equal(d.visits,null);assert.equal(d.pageviews,null);assert.equal(d.estimatedSuccessfulHomepageRequests,2);assert.equal(calls,1);
 }finally{globalThis.fetch=old;}
});
// Execute the actual new UI block against a deterministic DOM double. Not a real-browser visual test.
const script=readFileSync(new URL('../assets/js/finance-operational-shell.js',import.meta.url),'utf8');
const block=script.split('/* Owner-only aggregate homepage request estimates, never unique visitors or conversion. */')[1].split('/* Customer journey reporting:')[0];
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.listeners={};this.textContent='';this.hidden=false;this.disabled=false;this.open=false;}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 setAttribute(k,v){(this.attrs??={})[k]=v;}
 addEventListener(k,fn){(this.listeners[k]??=[]).push(fn);}
 async emit(k,e={}){await Promise.all((this.listeners[k]??[]).map(fn=>fn(e)));}
}
const all=(el)=>[el,...el.children.flatMap(all)];
function ui(fetcher){
 const panel=new Element('panel'),scope=new Element('select'),window=new Element('window'),document=new Element('document');let section;
 panel.after=s=>{section=s};document.querySelector=()=>panel;document.getElementById=()=>scope;document.createElement=tag=>new Element(tag);
 vm.runInNewContext(block,{document,window,fetch:fetcher,AbortController,encodeURIComponent});
 const find=(tag,text)=>all(section).find(n=>n.tag===tag&&(text===undefined||n.textContent===text));
 return {panel,scope,window,document,section,find};
}
test('UI makes no automatic read; chosen refresh renders independent totals and daily drilldown; scope changes clear',async()=>{
 let calls=0;
 const view=ui(async url=>{calls++;assert.match(url,/brand=KIN&source=homepage-requests&period=launch$/);return Response.json(homepageRequestReport(fixture(),windowFor()));});
 assert.equal(calls,0);const metric=view.find('button','—'),refresh=view.find('button','Refresh homepage requests'),details=view.find('details');
 assert.equal(metric.disabled,true);await refresh.emit('click');assert.equal(calls,1);assert.equal(metric.textContent,'17');assert.equal(details.hidden,false);
 await metric.emit('click');assert.equal(details.open,true);assert.equal(view.find('tbody').children.length,2);
 view.panel.hidden=true;await view.scope.emit('change');assert.equal(metric.textContent,'—');assert.equal(details.hidden,true);assert.equal(view.find('tbody').children.length,0);
});
test('UI rejects source mixing and clears/aborts in-flight data when page hides',async()=>{
 const data=homepageRequestReport(fixture(),windowFor());
 let view=ui(async()=>Response.json({...data,visits:17}));
 await view.find('button','Refresh homepage requests').emit('click');assert.equal(view.find('button','—').disabled,true);
 let resolve,signal;view=ui((_u,options)=>{signal=options.signal;return new Promise(r=>{resolve=r;});});
 const pending=view.find('button','Refresh homepage requests').emit('click');view.document.hidden=true;await view.document.emit('visibilitychange');assert.equal(signal.aborted,true);
 resolve(Response.json(data));await pending;assert.equal(view.find('button','—').disabled,true);assert.equal(view.find('tbody').children.length,0);
});
