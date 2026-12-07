// Pre-release read-only capability probe. No customer references, charge, cancellation,
// persistence or automatic attestation. One bounded history request and optional signed ping.
import {md5} from './payfast-md5.js';
import {parsePayfastHistory} from './plus-trial-live-first-receipt.mjs';
const encode=s=>encodeURIComponent(s).replace(/%20/g,'+').replace(/[!'()*~]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const deny=state=>({ok:false,state});
// Fixed classifications only; never expose raw provider headers, bodies,
// redirects, request signatures or merchant credentials.
function denialType(r){
 if(r.headers.get('cf-mitigated')==='challenge')return 'challenge';
 const type=(r.headers.get('content-type')||'').toLowerCase();
 if(type.includes('text/html'))return 'html';
 if(type.includes('application/json'))return 'json';
 return 'other';
}
function pingFailure(r){
 if(r.status===403)return 'history_403_ping_403_'+denialType(r);
 if(r.status===401)return 'history_403_ping_denied';
 if(r.status>=300&&r.status<400)return 'history_403_ping_redirect';
 if([400,404,429,500,502,503,504].includes(r.status))return 'history_403_ping_http_'+r.status;
 return 'history_403_ping_unverified';
}

// Only on history HTTP 403: distinguish a rejected signed ping from a
// successful ping. Neither result proves merchant permissions or IP settings.
async function isolate403({env,clock,fetchImpl}){
 try{
  const at=clock();if(!Number.isSafeInteger(at)||at<0)return deny('history_403_ping_unverified');
  const h={'merchant-id':env.PAYFAST_LIVE_MERCHANT_ID,version:'v1',timestamp:new Date(at).toISOString().slice(0,19)+'+00:00'};
  const v={...h,passphrase:env.PAYFAST_LIVE_PASSPHRASE.trim()};
  h.signature=md5(Object.keys(v).sort().map(k=>k+'='+encode(v[k])).join('&'));
  const r=await fetchImpl('https://api.payfast.co.za/ping',{method:'GET',headers:{...h,accept:'application/json','Cache-Control':'no-cache'},redirect:'manual',signal:AbortSignal.timeout(8000)});
  if(!r.ok||r.status!==200)return deny(pingFailure(r));
  const reader=r.body?.getReader();if(!reader)return deny('history_403_ping_unverified');
  let n=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>256){await reader.cancel();return deny('history_403_ping_oversized');}chunks.push(value);}
  const bytes=new Uint8Array(n);let p=0;for(const c of chunks){bytes.set(c,p);p+=c.byteLength;}
  const body=new TextDecoder('utf-8',{fatal:true}).decode(bytes).trim();
  return deny(body==='Payfast API'||body==='"Payfast API"'?'history_403_ping_ok':'history_403_ping_200_'+denialType(r));
 }catch(e){return deny(e?.name==='TimeoutError'||e?.name==='AbortError'?'history_403_ping_timeout':'history_403_ping_transport');}
}

export async function probeLiveHistory({env,clock=()=>Date.now(),fetchImpl=fetch}={}){
 if(env?.KINDELORA_LIVE_TRIAL_CHECKOUT_RELEASE_APPROVED==='true'||env?.KINDELORA_LIVE_TRIAL_ACCESS_RELEASE_APPROVED==='true')return deny('customer_release_enabled');
 if(env?.PAYFAST_TRIAL_LIVE_DB_IDENTITY_VERIFIED!=='true'||env?.PAYFAST_TRIAL_LIVE_PERIODIC_RUNNER_ENABLED!=='true'||!/^\d{8}$/.test(env.PAYFAST_LIVE_MERCHANT_ID||'')||env.PAYFAST_LIVE_MERCHANT_ID===env.PAYFAST_SANDBOX_MERCHANT_ID||typeof env.PAYFAST_LIVE_PASSPHRASE!=='string'||!env.PAYFAST_LIVE_PASSPHRASE.trim())return deny('history_probe_unavailable');
 try{
  const now=clock();if(!Number.isSafeInteger(now)||now<0)return deny('history_probe_unavailable');
  const day=new Date(now+7200000).toISOString().slice(0,10);
  const headers={'merchant-id':env.PAYFAST_LIVE_MERCHANT_ID,version:'v1',timestamp:new Date(now).toISOString().slice(0,19)+'+00:00'};
  // PayFast officially documents the daily history resource for a single day.
  // Use it as the primary diagnostic, not as a retry after an access denial.
  const query={date:day,limit:'1',offset:'0'};
  const values={...headers,...query,passphrase:env.PAYFAST_LIVE_PASSPHRASE.trim()};
  headers.signature=md5(Object.keys(values).sort().map(k=>k+'='+encode(values[k])).join('&'));
  const r=await fetchImpl('https://api.payfast.co.za/transactions/history/daily?'+new URLSearchParams(query),{method:'GET',headers:{...headers,accept:'application/json','Cache-Control':'no-cache'},redirect:'manual',signal:AbortSignal.timeout(8000)});
  if(r.status===403){const p=await isolate403({env,clock,fetchImpl});return {...p,historyDenialType:denialType(r)};}
  if(r.status!==200||!r.ok)return deny([400,401,403,404,429,500,502,503,504].includes(r.status)?'history_provider_http_'+r.status:'history_provider_unavailable');
  const reader=r.body?.getReader();if(!reader)return deny('history_contract_unverified');
  let n=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>32768){await reader.cancel();return deny('history_contract_unverified');}chunks.push(value);}
  const bytes=new Uint8Array(n);let p=0;for(const c of chunks){bytes.set(c,p);p+=c.byteLength;}
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  const rows=parsePayfastHistory(data.response);
  if(!rows||rows.length>1)return deny('history_contract_unverified');
  return {ok:true,historyEndpointVerified:true,historyResource:'daily',historyShapeVerified:true,timezoneVerified:false,trialSettlementVerified:false};
 }catch{return deny('history_probe_unavailable');}
}
