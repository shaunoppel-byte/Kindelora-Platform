import {collectReleaseSnapshot} from './gp23-github-snapshot.mjs';
import {PRODUCTION_GATE} from './gp23-trusted-check-publisher.mjs';
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&new Set(a).size===a.length&&new Set(b).size===b.length&&JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
const baseline=['static-qa.yml','p0-secure-login-contract.yml','payfast-itn-server-validation.yml','zero-cost-guard.yml'];
const fail=msg=>{throw Error(msg);};
async function workflowTree(get,revision){
 const commit=await get('/git/commits/'+revision);
 if(commit.sha!==revision||!sha(commit.tree?.sha))fail('invalid commit tree');
 const root=await get('/git/trees/'+commit.tree.sha);
 const github=root.tree?.filter(e=>e.path==='.github'&&e.type==='tree');
 if(root.sha!==commit.tree.sha||root.truncated!==false||github?.length!==1||!sha(github[0].sha))fail('invalid root inventory');
 const directory=await get('/git/trees/'+github[0].sha);
 const workflow=directory.tree?.filter(e=>e.path==='workflows'&&e.type==='tree');
 if(directory.sha!==github[0].sha||directory.truncated!==false||workflow?.length!==1||!sha(workflow[0].sha))fail('invalid workflow directory');
 const listing=await get('/git/trees/'+workflow[0].sha);
 if(listing.sha!==workflow[0].sha||listing.truncated!==false||!Array.isArray(listing.tree)||listing.tree.some(e=>e.type!=='blob'||!sha(e.sha)||typeof e.path!=='string'||e.path.includes('/'))||new Set(listing.tree.map(e=>e.path)).size!==listing.tree.length)fail('unsupported workflow tree');
 return {sha:listing.sha,blobs:new Map(listing.tree.map(e=>[e.path,e.sha]))};
}
// readAttestation is an independently authenticated, owner-controlled evidence source,
// not an issue comment, PR file, workflow output, or inventory inferred from observed runs.
// The producer must independently derive applicable workflow/jobs and verify review, risk,
// rollback and founder approval. This collector does not manufacture those attestations.
export async function collectAttestedRelease({get,readAttestation,prNumber,ruleId=29143573}={}){
 if(typeof get!=='function'||typeof readAttestation!=='function'||!positive(prNumber)||ruleId!==29143573)fail('invalid collector inputs');
 const snapshot=await collectReleaseSnapshot(get,prNumber,ruleId);
 const {head,base}=snapshot;
 const a=await readAttestation({repository:PRODUCTION_GATE.repository,prNumber,head,base});
 if(!a||a.repository!==PRODUCTION_GATE.repository||a.prNumber!==prNumber||a.head!==head||a.base!==base||a.inventoryVerified!==true||!same(a.files,snapshot.files)||!sha(a.baseWorkflowTree)||!sha(a.headWorkflowTree)||!Array.isArray(a.expected)||!a.expected.length||a.expected.length>500||!Array.isArray(a.extraChecks))fail('missing or mismatched independently reviewed inventory');
 const [bt,ht]=await Promise.all([workflowTree(get,base),workflowTree(get,head)]);
 if(bt.sha!==a.baseWorkflowTree||ht.sha!==a.headWorkflowTree||bt.sha!==ht.sha)fail('workflow tree changed or differs from reviewed inventory');
 const expected=a.expected;
 if(new Set(expected.map(e=>e?.workflowId)).size!==expected.length||new Set(expected.map(e=>e?.path)).size!==expected.length||expected.some(e=>!positive(e?.workflowId)||typeof e.path!=='string'||!/^\.github\/workflows\/[^/]+\.ya?ml$/.test(e.path)||!ht.blobs.has(e.path.split('/').at(-1))||!Array.isArray(e.jobs)||!e.jobs.length||e.jobs.some(j=>typeof j!=='string'||!j)||new Set(e.jobs).size!==e.jobs.length))fail('invalid expected workflow identity');
 // Verify registry and exact run/job identities independently of the manifest.
 for(const e of expected){
  const registry=await get('/actions/workflows/'+e.workflowId);
  if(registry.id!==e.workflowId||registry.path!==e.path||registry.state!=='active')fail('workflow registry drift');
  const matches=snapshot.rawRuns.filter(r=>r.workflow_id===e.workflowId);
  if(matches.length!==1||matches[0].path!==e.path||matches[0].head_sha!==head||matches[0].event!=='pull_request'||!positive(matches[0].id)||!positive(matches[0].run_attempt))fail('workflow run missing or mismatched');
  const run=matches[0];
  const jobs=[];let total;
  for(let page=1;page<=10;page++){
   const j=await get('/actions/runs/'+run.id+'/jobs?filter=latest&per_page=100&page='+page);
   if(!Array.isArray(j.jobs)||!Number.isSafeInteger(j.total_count)||j.total_count<0||total!==undefined&&total!==j.total_count)fail('job inventory drift');
   total=j.total_count;jobs.push(...j.jobs);
   if(j.jobs.length<100)break;
  }
  if(jobs.length!==total||!same(jobs.map(j=>j.name),e.jobs)||new Set(jobs.map(j=>j.id)).size!==jobs.length)fail('incomplete job inventory');
  for(const j of jobs){
   if(!positive(j.id)||j.run_id!==run.id||j.run_attempt!==run.run_attempt||j.head_sha!==head||j.status!=='completed'||j.conclusion!=='success')fail('job is not exact-attempt green');
   const found=snapshot.rawChecks.filter(c=>c.id===j.id&&c.name===j.name&&c.check_suite?.id===run.check_suite_id&&c.app?.id===15368&&c.head_sha===head&&c.status==='completed'&&c.conclusion==='success');
   if(found.length!==1)fail('job/check provenance mismatch');
  }
 }
 if(!same(snapshot.rawRuns.map(r=>String(r.workflow_id)),expected.map(e=>String(e.workflowId))))fail('unexpected workflow run');
 const workflowBlobs=baseline.map(name=>({path:'.github/workflows/'+name,head,base,baseBlob:bt.blobs.get(name),headBlob:ht.blobs.get(name)}));
 if(workflowBlobs.some(x=>!sha(x.baseBlob)||x.baseBlob!==x.headBlob))fail('baseline workflow drift');
 const [latest,main]=await Promise.all([get('/pulls/'+prNumber),get('/branches/main')]);
 if(latest.head?.sha!==head||latest.base?.sha!==base||latest.state!=='open'||latest.draft!==false||main.commit?.sha!==base)fail('revision moved during inventory verification');
 return {snapshot,evidence:{repository:a.repository,prNumber,head,base,inventoryVerified:true,expected,extraChecks:a.extraChecks,workflowBlobs,protectedContentUnchanged:a.protectedContentUnchanged===true,review:a.review??null,founderApproval:a.founderApproval??null}};
}
