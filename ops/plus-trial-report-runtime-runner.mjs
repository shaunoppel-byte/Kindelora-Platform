import {inspectReportPreflightRunner} from '../functions/_lib/plus-trial-report-preflight-auth.mjs';
const endpoint='https://kindelora.pages.dev/api/payfast/trial-report-preflight';
async function attempt(){
 const u=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);u.searchParams.set('audience','kin-report-intake-preflight-v1');
 const t=await fetch(u,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!t.ok)throw Error('OIDC unavailable');const {value}=await t.json();
 if(await inspectReportPreflightRunner('Bearer '+value,{allowPush:true})!=='verified')throw Error('OIDC identity unverified');
 const r=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+value},redirect:'error',signal:AbortSignal.timeout(15000)});
 if(r.headers.get('x-kin-report-preflight')!=='v1')return 'revision_pending';
 const d=await r.json();
 if(r.status===409&&['unsafe_flags','secret_format_unavailable','binding_unavailable','report_schema_mismatch','binding_isolation_unconfirmed','runtime_preflight_unavailable'].includes(d.state))throw Error(d.state);
 if(r.status!==200||d.ok!==true||d.schemaMatched!==true||d.bindingsDifferBySchema!==true||d.secretFormatValid!==true||d.intakeDisabled!==true||d.verified!==false||d.grantEntitlement!==false)throw Error('preflight_unverified');
 return 'pass';
}
try{for(let i=0;i<8;i++){if(await attempt()==='pass'){console.log('PASS production report intake schema, binding separation by schema and secret format; intake disabled; no payment attestation');process.exit(0);}if(i<7)await new Promise(r=>setTimeout(r,15000));}throw Error('deployment_revision_unavailable');}catch(e){console.error('BLOCKED: '+(/^[a-z_]+$/.test(e.message)?e.message:'runtime preflight unavailable'));process.exitCode=1;}
