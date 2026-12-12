import {decideTrustedGate} from './gp23-trusted-gate-decision.mjs';
import {createHash} from 'node:crypto';

// Trusted worker candidate, no credentials or HTTP server. Dependencies MUST be owner-controlled:
// collect() obtains fresh authenticated evidence from GitHub and an independently reviewed inventory;
// createCheck()/updateCheck() use only the scoped App installation token for this repository.
// No PR-supplied code, no merge capability. A single writer must be enforced by the host.
export const PRODUCTION_GATE=Object.freeze({repository:'shaunoppel-byte/Kindelora-Platform',appId:6168033,context:'GP-23 / full release gate'});
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const fingerprint=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function normalized(s,e,g){
 // Sort keys and arrays deterministically so API order changes do not masquerade as evidence drift.
 const canonical=x=>Array.isArray(x)?x.map(canonical).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
 return fingerprint(canonical({head:s.head,base:s.base,observedHead:s.observedHead,observedBase:s.observedBase,open:s.open,draft:s.draft,mergeable:s.mergeable,upToDate:s.upToDate,rulesVerified:s.rulesVerified,noBypass:s.noBypass,inventoryComplete:s.inventoryComplete,files:s.files,required:s.required,runs:s.rawRuns?.map(r=>[r.id,r.workflow_id,r.path,r.check_suite_id,r.event,r.head_sha,r.status,r.conclusion,r.run_attempt]),checks:s.rawChecks?.filter(c=>c.name!==g.context).map(c=>[c.id,c.name,c.app?.id,c.check_suite?.id,c.head_sha,c.status,c.conclusion]),evidence:e,gate:g}));
}

// Recovery uses only an authenticated, fixed-repository client, not the
// attestation collector. It can revoke current-head success, never publish it.
// A reachable GitHub API and an independently supervised host are still needed.
export async function revokeCurrentGate({prNumber,get,updateCheck}={}){
 const fail=reason=>({revoked:false,reason});
 if(!positive(prNumber)||typeof get!=='function'||typeof updateCheck!=='function')return fail('invalid recovery dependencies');
 const g=PRODUCTION_GATE;
 try{
  const path='/pulls/'+prNumber;
  const p=await get(path),head=p.head?.sha,base=p.base?.sha;
  if(p.number!==prNumber||p.state!=='open'||p.base?.repo?.full_name!==g.repository||p.head?.repo?.full_name!==g.repository||p.base?.ref!=='main'||!sha(head)||!sha(base))return fail('unbound recovery revision');
  const all=[];let total;
  for(let page=1;page<=10;page++){
   const q=await get('/commits/'+head+'/check-runs?filter=all&per_page=100&page='+page);
   if(!Array.isArray(q.check_runs)||!Number.isSafeInteger(q.total_count)||q.total_count<0||total!==undefined&&total!==q.total_count)return fail('check inventory drift');
   total=q.total_count;all.push(...q.check_runs);
   if(q.check_runs.length<100)break;
  }
  if(all.length!==total||all.some(c=>!positive(c.id))||new Set(all.map(c=>c.id)).size!==all.length)return fail('incomplete recovery inventory');
  const latest=await get(path);
  if(latest.number!==prNumber||latest.state!=='open'||latest.head?.sha!==head||latest.base?.sha!==base)return fail('recovery revision moved');
  const owned=all.filter(c=>c.name===g.context&&c.app?.id===g.appId&&c.head_sha===head);
  const successful=owned.filter(c=>c.conclusion==='success');
  let revoked=0;
  for(const c of successful){
   const out=await updateCheck(c.id,{status:'completed',conclusion:'failure',output:{title:'Release blocked',summary:'Fresh trusted release evidence unavailable; reevaluation required.'}});
   if(out?.id!==c.id||out.name!==g.context||out.app?.id!==g.appId||out.head_sha!==head||out.status!=='completed'||out.conclusion!=='failure')return fail('revocation not confirmed');
   revoked++;
  }
  const after=await get(path);
  if(after.head?.sha!==head||after.base?.sha!==base||after.state!=='open')return fail('revision moved after recovery');
  return {revoked:true,count:revoked,head,base};
 }catch{return fail('recovery unavailable');}
}

export async function publishTrustedReleaseCheck({prNumber,collect,createCheck,updateCheck,recoverCurrent}={}){
 const fail=reason=>({published:false,eligible:false,reason});
 if(!positive(prNumber)||typeof collect!=='function'||typeof createCheck!=='function'||typeof updateCheck!=='function')return fail('invalid trusted dependencies');
 const gate={...PRODUCTION_GATE,prNumber};
 let first,check;
 const current=async()=>{
  const x=await collect(prNumber);
  if(!x||!x.snapshot||!x.evidence)throw Error('missing trusted snapshot');
  const {snapshot:s,evidence:e}=x;
  if(!sha(s.head)||!sha(s.base)||e.repository!==gate.repository||e.prNumber!==prNumber||e.head!==s.head||e.base!==s.base||s.observedHead!==s.head||s.observedBase!==s.base||!Array.isArray(s.rawChecks))throw Error('unbound trusted snapshot');
  return x;
 };
 const confirm=(c,head,conclusion)=>positive(c?.id)&&c.name===gate.context&&c.app?.id===gate.appId&&c.head_sha===head&&c.status==='completed'&&c.conclusion===conclusion;
 const invalidate=async()=>{
  if(!check||!positive(check.id))return false;
  try {return confirm(await updateCheck(check.id,{status:'completed',conclusion:'failure',output:{title:'Release blocked',summary:'Evidence changed or could not be verified; fresh evaluation required.'}}),first.snapshot.head,'failure');}catch{return false;}
 };
 // Every ambiguous publication or collection failure must attempt independent recovery.
 const recover=async()=>{
  let revoked=await invalidate();
  if(typeof recoverCurrent==='function'){try{revoked=(await recoverCurrent(prNumber))?.revoked===true;}catch{revoked=false;}}
  return revoked;
 };
 try{
  first=await current();
  const decision=decideTrustedGate({...first,gate});
  const own=first.snapshot.rawChecks.filter(c=>c.name===gate.context);
  if(own.length>1||own.some(c=>c.app?.id!==gate.appId||c.head_sha!==first.snapshot.head||!positive(c.id)))return {...fail('ambiguous or spoofed check'),revoked:await recover()};
  if(own.length===1){check=own[0];}
  const second=await current();
  const d2=decideTrustedGate({...second,gate});
  if(normalized(first.snapshot,first.evidence,gate)!==normalized(second.snapshot,second.evidence,gate)){
   const revoked=await recover();
   return {...fail('evidence moved before publication'),revoked};
  }
  const eligible=decision.eligible===true&&d2.eligible===true;
  const conclusion=eligible?'success':'failure';
  const payload={status:'completed',conclusion,output:{title:eligible?'Full release gate passed':'Full release gate blocked',summary:eligible?'Trusted exact-revision CI, scope and release evidence reconciled.':'One or more required release controls were not verified.'}};
  const returned=check?await updateCheck(check.id,payload):await createCheck({name:gate.context,head_sha:first.snapshot.head,...payload});
  if(!confirm(returned,first.snapshot.head,conclusion)||check&&returned.id!==check.id)return {...fail('publisher returned unexpected identity'),revoked:await recover()};
  check=returned;
  const third=await current();
  const d3=decideTrustedGate({...third,gate});
  if(normalized(second.snapshot,second.evidence,gate)!==normalized(third.snapshot,third.evidence,gate)||eligible&&d3.eligible!==true){
   return {...fail('evidence moved after publication'),revoked:await recover()};
  }
  return {published:true,eligible,checkId:check.id,head:first.snapshot.head,base:first.snapshot.base};
 }catch{
  return {...fail('trusted collection or publication failed'),revoked:await recover()};
 }
}
