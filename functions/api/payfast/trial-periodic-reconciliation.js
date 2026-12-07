import {inspectReconciliationRunner} from '../../_lib/plus-trial-live-runner-auth.mjs';
import {finishExistingSandboxQA} from '../../_lib/plus-trial-release-sandbox-qa.mjs';
import {runTrialRecoveryStep,verifyStagedRecovery} from '../../_lib/plus-trial-live-periodic.mjs';
import {probeLiveHistory} from '../../_lib/plus-trial-live-history-probe.mjs';
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-kin-recovery-revision':'pages-runtime-v7'}});
export async function onRequestPost({request,env}={}){
 if(!request||new URL(request.url).origin!=='https://kindelora.pages.dev')return reply(403,{ok:false});
 const authorization=request.headers.get('authorization');
 if(!authorization)return reply(403,{ok:false});
 try{
  if(!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get('content-type')||''))return reply(415,{ok:false});
  const reader=request.body?.getReader();if(!reader)return reply(400,{ok:false});let n=0;const chunks=[];
  while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>512){await reader.cancel();return reply(413,{ok:false});}chunks.push(value);}
  const bytes=new Uint8Array(n);let p=0;for(const c of chunks){bytes.set(c,p);p+=c.byteLength;}
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(!data||Array.isArray(data)||typeof data!=='object'||Object.keys(data).length!==1)return reply(400,{ok:false});
  const diagnostic=data.probe===true||data.sandboxCleanup===true||data.recoveryPreflight===true||data.historyProbe===true;
  const identity=await inspectReconciliationRunner(authorization,{allowPush:diagnostic});
  if(identity!=='verified')return reply(403,{ok:false,reason:identity});
  if(data.historyProbe===true){const r=await probeLiveHistory({env});return reply(r.ok?200:409,r);}
  if(data.recoveryPreflight===true){const r=await verifyStagedRecovery(env);return reply(r.ok?200:409,r);}
  if(data.sandboxCleanup===true){const r=await finishExistingSandboxQA({env});return reply(r.ok?200:409,r);}
  // Allows real production authentication proof with all charging flags off.
  if(data.probe===true)return reply(200,{ok:true,authenticated:true,runnerEnabled:env?.PAYFAST_TRIAL_LIVE_PERIODIC_RUNNER_ENABLED==='true'});
  if(!Object.hasOwn(data,'cursor'))return reply(400,{ok:false});
  const r=await runTrialRecoveryStep({env,cursor:data.cursor});
  return reply(r.ok?200:503,r);
 }catch{return reply(400,{ok:false});}
}
export const onRequestGet=()=>reply(405,{ok:false});
