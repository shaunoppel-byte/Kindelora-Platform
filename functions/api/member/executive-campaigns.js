import {reply,ready,member} from './_auth.js';
import {channels,campaignCounts} from '../../_lib/campaign-counts.mjs';
const query=`query Campaigns($account:string!,$site:string!,$from:Time!,$to:Time!,$paths:[string!]){viewer{accounts(filter:{accountTag:$account}){rumPageloadEventsAdaptiveGroups(limit:9,filter:{siteTag:$site,datetime_geq:$from,datetime_lt:$to,requestPath_in:$paths}){dimensions{requestPath} count}}}}`;
export async function onRequestGet({request,env}){
 try{
 if(!ready(env)||!env.FINANCE_OWNER_MEMBER_ID)return reply({ok:false,error:'finance_unavailable'},503);
 const user=await member(request,env);if(!user)return reply({ok:false,error:'authentication_required'},401);
 if(user.id!==env.FINANCE_OWNER_MEMBER_ID)return reply({ok:false,error:'forbidden'},403);
 if(!env.FINANCE_CF_ANALYTICS_TOKEN||!env.FINANCE_CF_ACCOUNT_ID||!env.FINANCE_CF_KIN_SITE_TAG)return reply({ok:false,error:'analytics_not_configured'},503);
 const now=new Date(),from=new Date(now.getTime()-7*86400000).toISOString(),asOf=now.toISOString();
 const paths=channels.flatMap(c=>['/discover-'+c,'/discover-'+c+'.html']);
 const r=await fetch('https://api.cloudflare.com/client/v4/graphql',{method:'POST',headers:{Authorization:'Bearer '+env.FINANCE_CF_ANALYTICS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({query,variables:{account:env.FINANCE_CF_ACCOUNT_ID,site:env.FINANCE_CF_KIN_SITE_TAG,from,to:asOf,paths}})});
 if(!r.ok)throw Error();const d=await r.json(),a=d.data?.viewer?.accounts;
 if(d.errors?.length||!Array.isArray(a)||a.length!==1)throw Error();
 const counts=campaignCounts(a[0].rumPageloadEventsAdaptiveGroups);
 return reply({ok:true,source:'cloudflare_campaign_pageviews',brand:'KIN',from,asOf,counts});
 }catch{return reply({ok:false,error:'analytics_unavailable'},503);}
}
export const onRequest=()=>reply({ok:false,error:'method_not_allowed'},405,{allow:'GET'});
