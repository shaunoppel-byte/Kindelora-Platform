import {marketingAdmissionReady,reserveMarketingPoint} from '../../_lib/marketing-admission.mjs';
// First-party anonymous marketing measurement. No request-derived data persisted.
const origin='https://kindelora.pages.dev';
const response=(status,allow)=>new Response(null,{status,headers:{
 'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff',...(allow?{Allow:'POST'}:{})
}});
export async function onRequest({request,env}){
 try{
  const url=new URL(request.url);
  if(request.method!=='POST')return response(405,true);
  if(url.origin!==origin||url.pathname!=='/api/public/marketing-pageview'||url.search||url.hash)return response(403);
  if(request.headers.get('Origin')!==origin||request.headers.get('Sec-Fetch-Site')!=='same-origin'||request.headers.get('X-KIN-Marketing-Consent')!=='v2'||request.headers.has('Referer')||request.headers.has('Cookie')||request.headers.has('Authorization')||request.body!==null)return response(403);
  // Absent flag/binding is unavailable, not successful measurement.
  if(env?.KIN_MARKETING_METRICS_ENABLED!=='true'||!marketingAdmissionReady(env)||typeof env?.KIN_MARKETING_METRICS?.writeDataPoint!=='function')return response(503);
  const admission=await reserveMarketingPoint(env);
  if(admission!==204)return response(admission);
  // A spent reservation is never returned or retried, even if the write fails.
  env.KIN_MARKETING_METRICS.writeDataPoint({indexes:['KIN'],blobs:['public-introduction','consented-pageview-v2'],doubles:[1]});
  return response(204);
 }catch{return response(503);}
}
