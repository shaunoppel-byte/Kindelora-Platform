// Disabled by default. Metadata-only staging; no receipt or entitlement writes.
import {stageSignedReport} from '../../../ops/plus-trial-report-stage.mjs';
const URL_EXPECTED='https://kindelora.pages.dev/api/payfast/trial-report-intake';
const MAX=1048576;
const reply=(status,data={})=>new Response(JSON.stringify({...data,providerAuthenticated:false,coverageVerified:false,timezoneVerified:false,verified:false,grantEntitlement:false}),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function onRequestPost({request,env}={}){
 try{
  if(request?.url!==URL_EXPECTED||env?.KINDELORA_REPORT_INTAKE_ENABLED!=='true'||env?.KINDELORA_REPORT_INTAKE_DB_VERIFIED!=='true'||env?.KINDELORA_LIVE_TRIAL_CHECKOUT_RELEASE_APPROVED==='true'||env?.KINDELORA_LIVE_TRIAL_ACCESS_RELEASE_APPROVED==='true')return reply(404,{accepted:false});
  const key=env.KINDELORA_REPORT_INTAKE_HMAC_HEX;
  if(typeof key!=='string'||!/^[a-f0-9]{64}$/.test(key)||!env.REPORT_INTAKE_DB||env.REPORT_INTAKE_DB===env.DB)return reply(503,{accepted:false});
  if(!/^text\/csv(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('content-type')||''))return reply(415,{accepted:false});
  const manifestHeader=request.headers.get('x-kin-report-manifest'),signature=request.headers.get('x-kin-report-signature');
  if(!manifestHeader||manifestHeader.length>512||!signature||!/^[a-f0-9]{64}$/.test(signature))return reply(403,{accepted:false});
  const manifest=JSON.parse(manifestHeader);
  const declared=manifest?.reportBytes;
  if(!Number.isSafeInteger(declared)||declared<1||declared>MAX)return reply(400,{accepted:false});
  const length=request.headers.get('content-length');
  if(length!==null&&(!/^\d{1,7}$/.test(length)||Number(length)!==declared))return reply(400,{accepted:false});
  const reader=request.body?.getReader();if(!reader)return reply(400,{accepted:false});
  const report=new Uint8Array(declared);let n=0;
  while(true){const {done,value}=await reader.read();if(done)break;if(n+value.byteLength>declared){await reader.cancel();return reply(413,{accepted:false});}report.set(value,n);n+=value.byteLength;}
  if(n!==declared)return reply(400,{accepted:false});
  const secret=Uint8Array.from(key.match(/../g),v=>parseInt(v,16));
  const r=await stageSignedReport({db:env.REPORT_INTAKE_DB,report,envelope:{manifest,signature},secret});
  // Fixed redacted responses, no provider references, hashes, raw data or detailed failures.
  return r.accepted===true?reply(200,{accepted:true,duplicate:r.duplicate===true}):reply(409,{accepted:false});
 }catch{return reply(400,{accepted:false});}
}
export const onRequestGet=()=>reply(405,{accepted:false});
