import {marketingAdmissionReady} from '../../_lib/marketing-admission.mjs';
import {marketingQuery,marketingReport} from './_marketing-counts.mjs';
import {readHomepageRequests} from './_homepage-requests.mjs';
import {trafficWindow} from './_traffic-window.mjs';
import {reply,ready,member} from './_auth.js';
const query=`query Traffic($account:string!,$site:string!,$from:Time!,$to:Time!){viewer{accounts(filter:{accountTag:$account}){rumPageloadEventsAdaptiveGroups(limit:100,filter:{siteTag:$site,datetime_geq:$from,datetime_lt:$to},orderBy:[date_ASC]){dimensions{date} sum{visits} count}}}}`;
export async function onRequestGet({request,env}){
 try{
 if(!ready(env)||!env.FINANCE_OWNER_MEMBER_ID)return reply({ok:false,error:'finance_unavailable'},503);
 const user=await member(request,env);if(!user)return reply({ok:false,error:'authentication_required'},401);
 if(user.id!==env.FINANCE_OWNER_MEMBER_ID)return reply({ok:false,error:'forbidden'},403);
 const params=new URL(request.url).searchParams;
 const brand=params.get('brand')||'KIN';
 if(!['KIN','SMV'].includes(brand))return reply({ok:false,error:'invalid_brand'},400);
 const site=brand==='SMV'?env.FINANCE_CF_SMV_SITE_TAG:env.FINANCE_CF_KIN_SITE_TAG;
 const period=params.get('period')||'month';
 if(brand==='SMV'&&period==='launch')return reply({ok:false,error:'launch_date_unverified'},400);
 const source=params.get('source')||'rum';
 if(!['rum','marketing','homepage-requests'].includes(source)||source!=='rum'&&brand!=='KIN')return reply({ok:false,error:'invalid_source'},400);
 const now=new Date();
 if(source==='homepage-requests'){
  if(new URL(request.url).origin!=='https://kindelora.pages.dev')return reply({ok:false,error:'homepage_requests_unavailable'},503);
  if(!['launch','month','week','rolling7','today'].includes(period))return reply({ok:false,error:'invalid_period'},400);
  try{return reply(await readHomepageRequests(env,{period,now}));}
  catch{return reply({ok:false,error:'homepage_requests_unavailable'},503);}
 }
 const window=trafficWindow(period,now);
 if(window.error)return reply({ok:false,error:window.error},400);
 const {day,start}=window;
 if(source==='marketing'){
  if(!marketingAdmissionReady(env)||env.KIN_MARKETING_METRICS_REPORT_ENABLED!=='true'||env.KIN_MARKETING_METRICS_ENABLED!=='true'||!env.KIN_MARKETING_METRICS_VERIFIED_SINCE||!env.FINANCE_CF_ANALYTICS_TOKEN||!/^[a-f0-9]{32}$/.test(env.FINANCE_CF_ACCOUNT_ID||''))return reply({ok:false,error:'marketing_measurement_unavailable'},503);
  const from=start.toISOString(),asOf=now.toISOString();
  const {observedFrom,queryTo,sql}=marketingQuery({from,asOf,verifiedSince:env.KIN_MARKETING_METRICS_VERIFIED_SINCE});
  const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+env.FINANCE_CF_ACCOUNT_ID+'/analytics_engine/sql',{method:'POST',headers:{Authorization:'Bearer '+env.FINANCE_CF_ANALYTICS_TOKEN,'Content-Type':'text/plain'},body:sql,redirect:'error'});
  if(!r.ok)throw Error('upstream');
  const result=await r.json();if(result.errors?.length)throw Error('upstream');
  return reply(marketingReport(result,{from,asOf:queryTo,observedFrom,period}));
 }
 if(!env.FINANCE_CF_ANALYTICS_TOKEN||!env.FINANCE_CF_ACCOUNT_ID||!site)return reply({ok:false,error:'analytics_not_configured'},503);
 const response=await fetch('https://api.cloudflare.com/client/v4/graphql',{method:'POST',headers:{Authorization:'Bearer '+env.FINANCE_CF_ANALYTICS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({query,variables:{account:env.FINANCE_CF_ACCOUNT_ID,site,from:start.toISOString(),to:now.toISOString()}})});
 if(!response.ok)throw Error('upstream');const data=await response.json(),accounts=data.data?.viewer?.accounts,rows=accounts?.[0]?.rumPageloadEventsAdaptiveGroups;
 if(data.errors?.length||!Array.isArray(accounts)||accounts.length!==1||!Array.isArray(rows)||rows.length>=100)throw Error('upstream');
 if(rows.length===0)return reply({ok:false,error:'analytics_no_observations'},503);
 const daily=rows.map(r=>({date:r.dimensions?.date,visits:r.sum?.visits,pageviews:r.count}));
 if(!daily.every(r=>/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&[r.visits,r.pageviews].every(n=>Number.isSafeInteger(n)&&n>=0)))throw Error('invalid');
 const dates=new Set(daily.map(r=>r.date));
 if(dates.size!==daily.length||daily.some(r=>r.date<start.toISOString().slice(0,10)||r.date>day))throw Error('invalid dates');
 const visits=daily.reduce((a,r)=>a+r.visits,0),pageviews=daily.reduce((a,r)=>a+r.pageviews,0);
 if(!Number.isSafeInteger(visits)||!Number.isSafeInteger(pageviews))throw Error('invalid totals');
 if(visits===0&&pageviews===0)return reply({ok:false,error:'analytics_no_observations'},503);
 return reply({ok:true,source:'cloudflare_web_analytics',brand,period,from:start.toISOString(),asOf:now.toISOString(),daily,visits,pageviews});
 }catch{return reply({ok:false,error:'analytics_unavailable'},503);}
}
