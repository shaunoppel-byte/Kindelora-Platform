import {inspectReportPreflightRunner} from '../../_lib/plus-trial-report-preflight-auth.mjs';
import {inspectReportIntakeRuntime} from '../../_lib/plus-trial-report-runtime-preflight.mjs';
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-kin-report-preflight':'v1'}});
export async function onRequestPost({request,env}={}){
 if(request?.url!=='https://kindelora.pages.dev/api/payfast/trial-report-preflight'||!request.headers.get('authorization'))return reply(403,{ok:false});
 if(await inspectReportPreflightRunner(request.headers.get('authorization'),{allowPush:true})!=='verified')return reply(403,{ok:false});
 const r=await inspectReportIntakeRuntime(env);return reply(r.ok?200:409,r);
}
export const onRequestGet=()=>reply(405,{ok:false});
