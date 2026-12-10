import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectReleaseSnapshot} from './gp23-github-snapshot.mjs';
import {evaluateRelease} from './gp23-release-evidence.mjs';
import {inspectRelease} from './gp23-inspect-release.mjs';
const head='a'.repeat(40),base='b'.repeat(40);
const contexts=['validate','secure-login','server-validation','zero-cost-guard'];
function fixture(mode='normal'){
 let prReads=0;
 const pr={state:'open',draft:false,merged:false,mergeable:true,changed_files:mode==='pagination'?101:1,head:{sha:head,repo:{full_name:'example/project'}},base:{sha:base,ref:'main',repo:{full_name:'example/project'}}};
 const files=Array.from({length:pr.changed_files},(_,i)=>({filename:'docs/public-copy/copy-'+i+'.md'}));
 if(mode==='rename')files[0].previous_filename='functions/api/plus/checkout.js';
 const checks=contexts.map((name,i)=>({id:i+1,name,app:{id:15368},head_sha:head,status:'completed',conclusion:'success',check_suite:{id:100+i}}));
 const baseline=[['.github/workflows/static-qa.yml',406695771],['.github/workflows/p0-secure-login-contract.yml',425690729],['.github/workflows/payfast-itn-server-validation.yml',425849282],['.github/workflows/zero-cost-guard.yml',409637700]];
 const runs=mode==='integrated'?baseline.map(([path,workflow_id],i)=>({id:10+i,workflow_id,path,check_suite_id:100+i,event:'pull_request',head_sha:head,status:'completed',conclusion:'success'})):[{id:10,workflow_id:11,head_sha:head,status:'completed',conclusion:'success'}];
 const rule={id:123,enforcement:'active',target:'branch',conditions:{ref_name:{include:['~DEFAULT_BRANCH'],exclude:[]}},bypass_actors:[],current_user_can_bypass:'never',rules:[{type:'deletion'},{type:'non_fast_forward'},{type:'pull_request',parameters:{required_review_thread_resolution:true,required_approving_review_count:1}},{type:'required_status_checks',parameters:{strict_required_status_checks_policy:true,required_status_checks:contexts.map(context=>({context,integration_id:15368}))}}]};
 return async path=>{
  const u=new URL(path,'https://api.github.com'),page=Number(u.searchParams.get('page')||1),per=Number(u.searchParams.get('per_page')||100);
  const slice=a=>a.slice((page-1)*per,page*per);
  if(u.pathname==='/pulls/1'){prReads++;return mode==='moved'&&prReads>1?{...pr,head:{...pr.head,sha:'c'.repeat(40)}}:pr;}
  if(u.pathname==='/branches/main')return {protected:true,commit:{sha:base}};
  if(u.pathname==='/rulesets/123')return mode==='bypass'?{...rule,bypass_actors:[{actor_id:1}]}:rule;
  if(u.pathname.startsWith('/compare/'))return {behind_by:0};
  if(u.pathname==='/pulls/1/files')return mode==='incomplete'?[]:slice(files);
  if(u.pathname.endsWith('/check-runs'))return {total_count:checks.length,check_runs:slice(checks)};
  if(u.pathname==='/actions/runs')return {total_count:mode==='changed-count'&&u.searchParams.has('page')?2:runs.length,workflow_runs:slice(runs)};
  throw Error('unexpected path '+path);
 };
}
test('authoritative data never invents review or eligibility',async()=>{
 const e=await collectReleaseSnapshot(fixture(),1,123);
 assert.equal(e.rulesVerified,true);assert.equal(e.reviewRequirement,1);assert.equal(e.checks.length,4);assert.equal(e.runs.length,1);assert.equal(e.ciInventoryComplete,false);assert.equal(e.review,null);assert.equal(evaluateRelease(e).eligible,false);
});
test('paginates complete changed file inventory',async()=>assert.equal((await collectReleaseSnapshot(fixture('pagination'),1,123)).files.length,101));
test('includes old path on rename',async()=>assert.ok((await collectReleaseSnapshot(fixture('rename'),1,123)).files.includes('functions/api/plus/checkout.js')));
test('rejects moving head',async()=>assert.rejects(collectReleaseSnapshot(fixture('moved'),1,123),/snapshot moved/));
test('rejects incomplete file inventory',async()=>assert.rejects(collectReleaseSnapshot(fixture('incomplete'),1,123),/incomplete inventory/));
test('rejects changing CI inventory',async()=>assert.rejects(collectReleaseSnapshot(fixture('changed-count'),1,123),/inventory changed/));
test('does not verify a bypassed ruleset',async()=>assert.equal((await collectReleaseSnapshot(fixture('bypass'),1,123)).rulesVerified,false));

test('integrated: green baseline provenance never grants release without remaining evidence',async()=>{
 const x=await inspectRelease({get:fixture('integrated'),readBlobSha:async()=> 'd'.repeat(40),prNumber:1,ruleId:123});
 assert.equal(x.baselineProvenanceVerified,true);assert.equal(x.decision.eligible,false);assert.equal(x.counts.runs,4);
 assert.ok(x.decision.failures.includes('CI inventory missing'));
});
test('integrated: modified workflow definition blocks provenance',async()=>{
 const x=await inspectRelease({get:fixture('integrated'),readBlobSha:async(path,ref)=>ref===head?'e'.repeat(40):'d'.repeat(40),prNumber:1,ruleId:123});
 assert.equal(x.baselineProvenanceVerified,false);assert.equal(x.decision.eligible,false);assert.ok(x.decision.failures.includes('baseline provenance not verified'));
});
test('integrated: missing expected workflows cannot grant release',async()=>{
 const x=await inspectRelease({get:fixture(),readBlobSha:async()=> 'd'.repeat(40),prNumber:1,ruleId:123});
 assert.equal(x.baselineProvenanceVerified,false);assert.equal(x.decision.eligible,false);
});
test('integrated: failed immutable source read rejects decision',async()=>{
 await assert.rejects(inspectRelease({get:fixture('integrated'),readBlobSha:async()=>{throw Error('source unavailable')},prNumber:1,ruleId:123}),/source unavailable/);
});
