import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decideTrustedGate} from './gp23-trusted-gate-decision.mjs';
const head='a'.repeat(40),base='b'.repeat(40),blob='c'.repeat(40);
const policy=[['validate',406695771,'.github/workflows/static-qa.yml'],['secure-login',425690729,'.github/workflows/p0-secure-login-contract.yml'],['server-validation',425849282,'.github/workflows/payfast-itn-server-validation.yml'],['zero-cost-guard',409637700,'.github/workflows/zero-cost-guard.yml']];
function fixture(){
 const gate={context:'GP-23 / full release gate',appId:123456,repository:'test/repo',prNumber:1};
 const rawRuns=policy.map(([name,id,path],i)=>({id:i+1,workflow_id:id,path,check_suite_id:100+i,head_sha:head,event:'pull_request',status:'completed',conclusion:'success'}));
 const rawChecks=policy.map(([name],i)=>({id:200+i,name,app:{id:15368},check_suite:{id:100+i},head_sha:head,status:'completed',conclusion:'success'}));
 const snapshot={head,base,observedHead:head,observedBase:base,open:true,draft:false,mergeable:true,upToDate:true,rulesVerified:true,noBypass:true,inventoryComplete:true,files:['docs/public-copy/example.md'],rawRuns,rawChecks,required:[...policy.map(([context])=>({context,integrationId:15368})),{context:gate.context,integrationId:gate.appId}]};
 const evidence={head,base,repository:gate.repository,prNumber:gate.prNumber,inventoryVerified:true,expected:policy.map(([name,workflowId])=>({workflowId,jobs:[name]})),workflowBlobs:policy.map(([,id,path])=>({path,head,base,baseBlob:blob,headBlob:blob})),protectedContentUnchanged:true,review:{head,base,kind:'automated',accepted:true,limitationsRecorded:true,rollbackVerified:true}};
 return {snapshot,evidence,gate};
}
test('fully reconciled low risk fixture',()=>assert.equal(decideTrustedGate(fixture()).eligible,true));
const negative=[
 ['missing gate requirement',f=>f.snapshot.required.pop()],
 ['wrong app requirement',f=>f.snapshot.required.at(-1).integrationId=15368],
 ['stale base',f=>f.evidence.base='d'.repeat(40)],
 ['wrong PR',f=>f.evidence.prNumber=2],
 ['spoofed gate',f=>f.snapshot.rawChecks.push({name:f.gate.context,app:{id:15368},head_sha:head})],
 ['missing expected job',f=>f.snapshot.rawChecks.pop()],
 ['failed run',f=>f.snapshot.rawRuns[0].conclusion='failure'],
 ['changed baseline source',f=>f.evidence.workflowBlobs[0].headBlob='d'.repeat(40)],
 ['missing review',f=>delete f.evidence.review],
 ['elevated without exact approval',f=>f.snapshot.files=['functions/checkout.js']],
 ['draft',f=>f.snapshot.draft=true],
 ['bypass',f=>f.snapshot.noBypass=false],
 ['unverified inventory',f=>f.evidence.inventoryVerified=false],
 ['malformed required status',f=>f.snapshot.required.push(null)],
 ['different repository',f=>f.evidence.repository='other/repo']
];
for(const [name,mutate] of negative)test(name,()=>{const f=fixture();mutate(f);assert.equal(decideTrustedGate(f).eligible,false);});
test('dedicated pending gate is not circular',()=>{const f=fixture();f.snapshot.rawChecks.push({name:f.gate.context,app:{id:f.gate.appId},head_sha:head,status:'in_progress'});assert.equal(decideTrustedGate(f).eligible,true);});
test('elevated exact approved fixture',()=>{const f=fixture();f.snapshot.files=['functions/checkout.js'];f.evidence.founderApproval={head,base,scopeVerified:true};assert.equal(decideTrustedGate(f).eligible,true);});
