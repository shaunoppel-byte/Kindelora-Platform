import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectAttestedRelease} from './gp23-attested-evidence-collector.mjs';
import {PRODUCTION_GATE as g} from './gp23-trusted-check-publisher.mjs';
const head='a'.repeat(40),base='b'.repeat(40),root='c'.repeat(40),dir='d'.repeat(40),wt='e'.repeat(40),blob='f'.repeat(40);
const path='.github/workflows/static-qa.yml',files=['docs/public-copy/example.md'];
function harness(change=()=>{}){
 const check={id:100,name:'validate',head_sha:head,app:{id:15368},check_suite:{id:200},status:'completed',conclusion:'success'};
 const run={id:300,workflow_id:406695771,path,head_sha:head,check_suite_id:200,event:'pull_request',status:'completed',conclusion:'success',run_attempt:1};
 const job={id:100,name:'validate',run_id:300,run_attempt:1,head_sha:head,status:'completed',conclusion:'success'};
 const pr={head:{sha:head,repo:{full_name:g.repository}},base:{sha:base,ref:'main',repo:{full_name:g.repository}},state:'open',draft:false,merged:false,mergeable:true,changed_files:1};
 const rule={id:29143573,enforcement:'active',target:'branch',conditions:{ref_name:{include:['~DEFAULT_BRANCH'],exclude:[]}},bypass_actors:[],current_user_can_bypass:'never',rules:[{type:'deletion'},{type:'non_fast_forward'},{type:'pull_request',parameters:{required_review_thread_resolution:true}},{type:'required_status_checks',parameters:{strict_required_status_checks_policy:true,required_status_checks:[]}}]};
 const attestation={repository:g.repository,prNumber:1,head,base,inventoryVerified:true,files,baseWorkflowTree:wt,headWorkflowTree:wt,expected:[{workflowId:406695771,path,jobs:['validate']}],extraChecks:[]};
 const get=async p=>{
  let x;
  if(p==='/pulls/1')x=pr;
  else if(p.startsWith('/pulls/1/files?'))x=[{filename:files[0]}];
  else if(p==='/branches/main')x={commit:{sha:base},protected:true};
  else if(p==='/rulesets/29143573')x=rule;
  else if(p.startsWith('/compare/'))x={behind_by:0};
  else if(p.startsWith('/commits/'))x={total_count:1,check_runs:[check]};
  else if(p.startsWith('/actions/runs?'))x={total_count:1,workflow_runs:[run]};
  else if(p==='/actions/workflows/406695771')x={id:406695771,path,state:'active'};
  else if(p.startsWith('/actions/runs/300/jobs?'))x={total_count:1,jobs:[job]};
  else if(p.startsWith('/git/commits/'))x={sha:p.split('/').at(-1),tree:{sha:root}};
  else if(p==='/git/trees/'+root)x={sha:root,truncated:false,tree:[{path:'.github',type:'tree',sha:dir}]};
  else if(p==='/git/trees/'+dir)x={sha:dir,truncated:false,tree:[{path:'workflows',type:'tree',sha:wt}]};
  else if(p==='/git/trees/'+wt)x={sha:wt,truncated:false,tree:['static-qa.yml','p0-secure-login-contract.yml','payfast-itn-server-validation.yml','zero-cost-guard.yml'].map(path=>({path,type:'blob',sha:blob}))};
  else throw Error('unhandled fixture '+p);
  x=structuredClone(x);change(p,x);return x;
 };
 return {prNumber:1,get,readAttestation:async()=>{const a=structuredClone(attestation);change('attestation',a);return a;}};
}
test('collects exact independently attested inventory without inventing approvals',async()=>{const x=await collectAttestedRelease(harness());assert.equal(x.evidence.inventoryVerified,true);assert.equal(x.evidence.review,null);assert.equal(x.evidence.founderApproval,null);});
const cases=[
 ['wrong revision',(p,x)=>{if(p==='attestation')x.head=base;}],
 ['unverified inventory',(p,x)=>{if(p==='attestation')x.inventoryVerified=false;}],
 ['changed files',(p,x)=>{if(p==='attestation')x.files=['other'];}],
 ['changed workflow tree',(p,x)=>{if(p==='attestation')x.headWorkflowTree=base;}],
 ['registry drift',(p,x)=>{if(p.startsWith('/actions/workflows/'))x.state='disabled_manually';}],
 ['failed job',(p,x)=>{if(p.includes('/jobs?'))x.jobs[0].conclusion='failure';}],
 ['wrong job attempt',(p,x)=>{if(p.includes('/jobs?'))x.jobs[0].run_attempt=2;}],
 ['wrong job ID',(p,x)=>{if(p.includes('/jobs?'))x.jobs[0].id=999;}],
 ['incomplete jobs',(p,x)=>{if(p.includes('/jobs?'))x.total_count=2;}],
 ['truncated tree',(p,x)=>{if(p==='/git/trees/'+wt)x.truncated=true;}]
];
for(const [name,mutate] of cases)test(name,async()=>assert.rejects(collectAttestedRelease(harness(mutate))));
