// Called only by reviewed main workflow. No secrets or customer references logged.
import {inspectReconciliationRunner} from '../functions/_lib/plus-trial-live-runner-auth.mjs';
const endpoint='https://kindelora.pages.dev/api/payfast/trial-periodic-reconciliation',aud='kin-trial-reconciliation-v1';
async function call(body){
 const url=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
 url.searchParams.set('audience',aud);
 const tokenResponse=await fetch(url,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!tokenResponse.ok)throw Error('OIDC unavailable');
 const {value}=await tokenResponse.json();
 if(typeof value!=='string')throw Error('OIDC unavailable');
 // Preflight the signed token using the exact same reviewed verifier.
 // Do not print the token or any decoded claims.
 const identity=await inspectReconciliationRunner('Bearer '+value,{allowPush:body.probe===true||body.sandboxCleanup===true||body.recoveryPreflight===true||body.historyProbe===true});
 if(identity!=='verified')throw Error('OIDC local identity verification failed: '+identity);
 const r=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+value,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(45000)});
 const revision=r.headers.get('x-kin-recovery-revision')==='pages-runtime-v8';
 if(!r.ok){
  let category='unknown',denial='';
  if(revision){
   try{const d=await r.json();if(['token_format','token_header','issuer','audience','repository_identity','workflow_ref','branch','event','subject','runner_or_visibility','token_time','key_fetch','key_fetch_exception','key_body','key_size','key_set','key_match','key_import','signature','signature_exception','verification_exception','sandbox_unavailable','exact_test_unavailable','provider_lookup_unavailable','schedule_unverified','cancellation_unconfirmed','cancellation_not_persisted','sandbox_qa_unavailable','history_probe_unavailable','history_provider_unavailable','history_403_ping_ok','history_403_ping_denied','history_403_ping_unverified','history_403_ping_redirect','history_403_ping_oversized','history_403_ping_timeout','history_403_ping_transport',...['challenge','html','json','other'].flatMap(t=>['history_403_ping_403_'+t,'history_403_ping_200_'+t]),...['400','404','429','500','502','503','504'].map(n=>'history_403_ping_http_'+n),...['400','401','403','404','429','500','502','503','504'].map(n=>'history_provider_http_'+n),'history_contract_unverified','customer_release_enabled'].includes(d.reason||d.state))category=d.reason||d.state;if(body.historyProbe===true&&['challenge','html','json','other'].includes(d.historyDenialType))denial='; history denial type='+d.historyDenialType;}catch{}
  }
  throw Error('Recovery endpoint HTTP '+r.status+'; revision='+ (revision?'current':'unconfirmed')+'; category='+category+denial);
 }
 if(!revision)throw Error('Recovery endpoint revision unconfirmed');
 const d=await r.json();if(d.ok!==true)throw Error('Recovery endpoint unavailable');return d;
}
try{
 let probe;
 // Pages deployment can complete shortly after the merge event. Only the
 // read-only probe is retried, never an ambiguous cancellation request.
 for(let i=0;i<8;i++){
  try{probe=await call({probe:true});break;}catch(e){if(i===7)throw e;await new Promise(r=>setTimeout(r,15000));}
 }
 if(probe.authenticated!==true)throw Error('Authentication proof unavailable');
 console.log('PASS production scheduler authentication; runner enabled='+String(probe.runnerEnabled===true));
 if(process.env.VERIFY_STAGED_RECOVERY==='true'){
  if(probe.runnerEnabled!==true)throw Error('Recovery runner not configured');
  const result=await call({recoveryPreflight:true});
  if(result.emptyQueueVerified!==true||result.runnerEnabled!==true)throw Error('Staged recovery query unavailable');
  console.log('PASS production recovery infrastructure and real empty D1 queue query; customer checkout remains disabled');
 }
 if(process.env.VERIFY_LIVE_HISTORY==='true'){
  const history=await call({historyProbe:true});
  if(history.historyEndpointVerified!==true||history.historyResource!=='daily'||history.historyShapeVerified!==true||history.timezoneVerified!==false||history.trialSettlementVerified!==false)throw Error('Live history proof unavailable');
  console.log('PASS live PayFast daily history endpoint and response contract; range endpoint, timezone and trial settlement remain unverified');
 }
 if(process.env.FINISH_EXISTING_SANDBOX==='true'){
  const result=await call({sandboxCleanup:true});
  if(result.sandboxOnly!==true||result.providerCancellationConfirmed!==true)throw Error('Sandbox cleanup not verified');
  console.log('PASS existing sandbox mandate independently cancelled and persisted');
 }
 if(process.env.RUN_RECOVERY==='true'){
  if(probe.runnerEnabled!==true)throw Error('Recovery not enabled');
  let cursor=null,complete=0,pending=0;
  for(let i=0;i<10;i++){
   const r=await call({cursor});
   if(r.done===true){console.log('PASS bounded recovery cycle: complete='+complete+' pending='+pending);process.exit(0);}
   if(typeof r.nextCursor!=='string'||!/^kin_live_trial_[A-Za-z0-9_-]{1,112}$/.test(r.nextCursor)||(cursor!==null&&r.nextCursor<=cursor))throw Error('Invalid recovery cursor');
   cursor=r.nextCursor;if(r.complete===true)complete++;else pending++;
  }
  // Do not silently claim queue drainage or imply sufficient capacity.
  throw Error('Recovery cycle limit reached; operator review required');
 }
}catch(e){console.error('BLOCKED: '+(e.message.startsWith('Recovery endpoint HTTP ')||/^OIDC local identity verification failed: [a-z_]+$/.test(e.message)?e.message:'scheduler verification/recovery incomplete'));process.exitCode=1;}
