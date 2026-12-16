// Owner-only fixed aggregate of existing HTTP observations. Never a visitor or page-view metric.
import {trafficWindow} from './_traffic-window.mjs';
export const HOMEPAGE_SOURCE='cloudflare_http_request_estimate';
export const HOMEPAGE_SCOPE='KIN-homepage-http-200';
const DAY=86400000, MAX_DAYS=30, LIMIT=100, LAUNCH='2026-11-27T00:00:00.000Z';
const periods=new Set(['launch','month','week','rolling7','today']);
const iso=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const validDate=s=>typeof s==='string'&&iso(s+'T00:00:00.000Z');
const positive=v=>{
 if(typeof v==='string'&&/^\d+$/.test(v))v=Number(v);
 if(!Number.isSafeInteger(v)||v<1)throw Error('invalid count');
 return v;
};
export function homepageRequestQuery({period,now,verifiedSince}){
 if(!periods.has(period)||!(now instanceof Date)||!Number.isFinite(now.getTime())||!iso(verifiedSince)||verifiedSince<LAUNCH)throw Error('invalid window');
 const from=period==='launch'?LAUNCH:trafficWindow(period,now).start?.toISOString();
 if(!iso(from))throw Error('invalid window');
 const asOf=new Date(Math.floor(now.getTime()/1000)*1000).toISOString();
 const observedFrom=new Date(Math.ceil(Math.max(Date.parse(from),Date.parse(verifiedSince),Date.parse(asOf)-MAX_DAYS*DAY)/1000)*1000).toISOString();
 if(observedFrom>=asOf)throw Error('no interval');
 // Fixed host, root path and success status: no caller-defined URL/path, identity, or raw events.
 const sql="SELECT toDate(timestamp) AS day, count(*) AS records, sum(sampleInterval) AS estimatedSuccessfulHomepageRequests FROM events.httpRequests"+
 " WHERE clientRequestHttpHost = 'kindelora.pages.dev' AND clientRequestPath = '/' AND edgeResponseStatus = 200"+
 " AND timestamp >= '"+observedFrom+"' AND timestamp < '"+asOf+"' GROUP BY day ORDER BY day LIMIT "+LIMIT+" FORMAT JSON";
 return {period,from,observedFrom,asOf,sql};
}
export function homepageRequestReport(result,{period,from,observedFrom,asOf}){
 if(!periods.has(period)||![from,observedFrom,asOf].every(iso)||observedFrom<from||observedFrom>=asOf||Date.parse(asOf)-Date.parse(observedFrom)>MAX_DAYS*DAY)throw Error('invalid interval');
 const rows=result?.data,meta=result?.meta;
 // Observed grouped response schema; never infer zero from omitted dates, or accept a truncated response.
 if(result?.errors?.length||!Array.isArray(rows)||rows.length<1||rows.length>MAX_DAYS+1||result.rows!==rows.length||result.rows_before_limit_at_least!==rows.length||
 !Array.isArray(meta)||meta.length!==3||!['day:Date','records:Int64','estimatedSuccessfulHomepageRequests:Int64'].every((s,i)=>s===meta[i]?.name+':'+meta[i]?.type))throw Error('unavailable');
 const endDay=new Date(Date.parse(asOf)-1).toISOString().slice(0,10);
 const daily=rows.map(row=>{
  if(!validDate(row?.day)||row.day<observedFrom.slice(0,10)||row.day>endDay)throw Error('invalid day');
  const sampledRecords=positive(row.records),estimatedSuccessfulHomepageRequests=positive(row.estimatedSuccessfulHomepageRequests);
  if(estimatedSuccessfulHomepageRequests<sampledRecords)throw Error('invalid weight');
  return {date:row.day,sampledRecords,estimatedSuccessfulHomepageRequests};
 });
 if(daily.some((r,i)=>i>0&&r.date<=daily[i-1].date))throw Error('unordered or duplicate day');
 const estimatedSuccessfulHomepageRequests=positive(daily.reduce((n,r)=>n+r.estimatedSuccessfulHomepageRequests,0));
 const sampledRecords=positive(daily.reduce((n,r)=>n+r.sampledRecords,0));
 return {ok:true,source:HOMEPAGE_SOURCE,scope:HOMEPAGE_SCOPE,brand:'KIN',period,from,observedFrom,asOf,partialCoverage:observedFrom!==from,observedRecordsOnly:true,
  sampledRecords,estimatedSuccessfulHomepageRequests,visits:null,pageviews:null,uniqueVisitors:null,daily};
}
export async function readHomepageRequests(env,{period,now},fetcher=fetch){
 if(env.FINANCE_KIN_HOMEPAGE_REQUESTS_ENABLED!=='true'||!env.FINANCE_CF_ANALYTICS_TOKEN||!/^[a-f0-9]{32}$/.test(env.FINANCE_CF_ACCOUNT_ID||''))throw Error('unconfigured');
 const w=homepageRequestQuery({period,now,verifiedSince:env.FINANCE_KIN_HOMEPAGE_REQUESTS_VERIFIED_SINCE});
 const url=new URL('https://api.cloudflare.com/client/v4/accounts/'+env.FINANCE_CF_ACCOUNT_ID+'/analytics/sql');
 url.searchParams.set('query',w.sql);
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);
 try{
  const r=await fetcher(url.toString(),{method:'GET',headers:{Authorization:'Bearer '+env.FINANCE_CF_ANALYTICS_TOKEN,Accept:'application/json'},signal:controller.signal,redirect:'error',cache:'no-store'});
  if(!r.ok||controller.signal.aborted)throw Error('upstream');
  const data=await r.json();if(controller.signal.aborted)throw Error('timeout');
  return homepageRequestReport(data,w);
 }finally{clearTimeout(timeout);}
}
