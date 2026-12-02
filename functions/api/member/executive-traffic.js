import {reply,ready,member} from './_auth.js';
const query=`query Traffic($account:string!,$site:string!,$from:Time!,$to:Time!){viewer{accounts(filter:{accountTag:$account}){rumPageloadEventsAdaptiveGroups(limit:100,filter:{siteTag:$site,datetime_geq:$from,datetime_lt:$to},orderBy:[date_ASC]){dimensions{date} sum{visits} count}}}}`;
export async function onRequestGet({request,env}){
 try{
 if(!ready(env)||!env.FINANCE_OWNER_MEMBER_ID)return reply({ok:false,error:'finance_unavailable'},503);
 const user=await member(request,env);if(!user)return reply({ok:false,error:'authentication_required'},401);
 if(user.id!==env.FINANCE_OWNER_MEMBER_ID)return reply({ok:false,error:'forbidden'},403);
 const period=new URL(request.url).searchParams.get('period')||'month';
 const now=new Date(),day=now.toISOString().slice(0,10),start=new Date(day+'T00:00:00Z');
 if(period==='week')start.setUTCDate(start.getUTCDate()-6);else if(period==='month')start.setUTCDate(1);else if(period==='launch')start.setTime(Date.parse('2026-11-27T00:00:00Z'));else if(period!=='today')return reply({ok:false,error:'invalid_period'},400);
 if(now-start>90*86400000)return reply({ok:false,error:'period_unavailable'},400);
 if(!env.FINANCE_CF_ANALYTICS_TOKEN||!env.FINANCE_CF_ACCOUNT_ID||!env.FINANCE_CF_KIN_SITE_TAG)return reply({ok:false,error:'analytics_not_configured'},503);
 const response=await fetch('https://api.cloudflare.com/client/v4/graphql',{method:'POST',headers:{Authorization:'Bearer '+env.FINANCE_CF_ANALYTICS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({query,variables:{account:env.FINANCE_CF_ACCOUNT_ID,site:env.FINANCE_CF_KIN_SITE_TAG,from:start.toISOString(),to:now.toISOString()}})});
 if(!response.ok)throw Error('upstream');const data=await response.json(),accounts=data.data?.viewer?.accounts,rows=accounts?.[0]?.rumPageloadEventsAdaptiveGroups;
 if(data.errors?.length||!Array.isArray(accounts)||accounts.length!==1||!Array.isArray(rows)||rows.length>=100)throw Error('upstream');
 if(rows.length===0){
 const siteResponse=await fetch('https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(env.FINANCE_CF_ACCOUNT_ID)+'/rum/site_info/'+encodeURIComponent(env.FINANCE_CF_KIN_SITE_TAG),{headers:{Authorization:'Bearer '+env.FINANCE_CF_ANALYTICS_TOKEN}});
 if(!siteResponse.ok)throw Error('site verification unavailable');
 const site=await siteResponse.json(),details=site.result;
 if(site.success!==true||details?.site_tag!==env.FINANCE_CF_KIN_SITE_TAG||details.ruleset?.enabled!==true||!Array.isArray(details.rules)||!details.rules.some(r=>r.host==='kindelora.pages.dev'&&r.inclusive===true&&r.is_paused!==true))throw Error('site verification unavailable');
 }
 const daily=rows.map(r=>({date:r.dimensions?.date,visits:r.sum?.visits,pageviews:r.count}));
 if(!daily.every(r=>/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&[r.visits,r.pageviews].every(n=>Number.isSafeInteger(n)&&n>=0)))throw Error('invalid');
 const dates=new Set(daily.map(r=>r.date));
 if(dates.size!==daily.length||daily.some(r=>r.date<start.toISOString().slice(0,10)||r.date>day))throw Error('invalid dates');
 const visits=daily.reduce((a,r)=>a+r.visits,0),pageviews=daily.reduce((a,r)=>a+r.pageviews,0);
 if(!Number.isSafeInteger(visits)||!Number.isSafeInteger(pageviews))throw Error('invalid totals');
 return reply({ok:true,source:'cloudflare_web_analytics',brand:'KIN',period,from:start.toISOString(),asOf:now.toISOString(),daily,visits,pageviews});
 }catch{return reply({ok:false,error:'analytics_unavailable'},503);}
}
