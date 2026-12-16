// Separate aggregate estimate; never represent these events as visits or unique people.
export const DATASET='kin_marketing_pageviews_v1';
const utc=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&utc(s+'T00:00:00.000Z');
const sqlTime=s=>s.slice(0,19).replace('T',' ');
export function marketingQuery({from,asOf,verifiedSince}){
 if(![from,asOf,verifiedSince].every(utc)||Date.parse(from)>Date.parse(asOf)||Date.parse(verifiedSince)>Date.parse(asOf))throw Error('invalid interval');
 const earliest=new Date(Date.parse(asOf)-89*86400000).toISOString();
 const boundary=[from,verifiedSince,earliest].sort().at(-1);
 const observedFrom=new Date(Math.ceil(Date.parse(boundary)/1000)*1000).toISOString();
 const queryTo=new Date(Math.floor(Date.parse(asOf)/1000)*1000).toISOString();
 if(observedFrom>=queryTo)throw Error('no covered interval');
 // Inputs are validated ISO timestamps converted to whole seconds; output marks coverage explicitly.
 return {observedFrom,queryTo,sql:"SELECT toDate(timestamp) AS day, SUM(_sample_interval) AS estimate FROM "+DATASET+
  " WHERE index1 = 'KIN' AND blob1 = 'public-introduction' AND blob2 = 'consented-pageview-v2'"+
  " AND timestamp >= toDateTime('"+sqlTime(observedFrom)+"') AND timestamp < toDateTime('"+sqlTime(queryTo)+"') GROUP BY day ORDER BY day LIMIT 90 FORMAT JSON"};
}
export function marketingReport(data,{from,asOf,observedFrom,period}){
 if(![from,asOf,observedFrom].every(utc)||from>observedFrom||observedFrom>=asOf||!Array.isArray(data?.data)||data.data.length===0||data.data.length>=90)throw Error('no reliable observations');
 // The provider may report additional rows beyond the returned result; never present a truncated response as complete.
 if(data.rows!==undefined&&(!Number.isSafeInteger(data.rows)||data.rows!==data.data.length))throw Error('invalid row count');
 if(data.rows_before_limit_at_least!==undefined&&(!Number.isSafeInteger(data.rows_before_limit_at_least)||data.rows_before_limit_at_least!==data.data.length))throw Error('partial provider response');
 const daily=data.data.map(r=>{
  const n=r?.estimate;
  const estimate=typeof n==='string'&&/^[0-9]+$/.test(n)?Number(n):n;
  if(!validDay(r?.day)||!Number.isSafeInteger(estimate)||estimate<1||r.day<observedFrom.slice(0,10)||r.day>asOf.slice(0,10))throw Error('invalid observation');
  return {date:r.day,estimatedPageviews:estimate};
 });
 if(new Set(daily.map(r=>r.date)).size!==daily.length)throw Error('duplicate dates');
 const estimatedPageviews=daily.reduce((n,r)=>n+r.estimatedPageviews,0);
 if(!Number.isSafeInteger(estimatedPageviews))throw Error('invalid total');
 return {ok:true,source:'cloudflare_analytics_engine',scope:'public-introduction-consented-only',brand:'KIN',period,from,observedFrom,asOf,partialCoverage:observedFrom!==from,observedRecordsOnly:true,estimatedPageviews,visits:null,daily};
}
