import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publishTrustedReleaseCheck,revokeCurrentGate,PRODUCTION_GATE} from './gp23-trusted-check-publisher.mjs';
const head='a'.repeat(40),base='b'.repeat(40),blob='c'.repeat(40);
const policy=[['validate',406695771,'.github/workflows/static-qa.yml'],['secure-login',425690729,'.github/workflows/p0-secure-login-contract.yml'],['server-validation',425849282,'.github/workflows/payfast-itn-server-validation.yml'],['zero-cost-guard',409637700,'.github/workflows/zero-cost-guard.yml']];
function harness(change=()=>{}){
 let count=0;const writes=[];
 const g=PRODUCTION_GATE;
 const rawRuns=policy.map(([name,id,path],i)=>({id:i+1,workflow_id:id,path,check_suite_id:100+i,head_sha:head,event:'pull_request',status:'completed',conclusion:'success',run_attempt:1}));
 const rawChecks=policy.map(([name],i)=>({id:200+i,name,app:{id:15368},check_suite:{id:100+i},head_sha:head,status:'completed',conclusion:'success'}));
 const snapshot={head,base,observedHead:head,observedBase:base,open:true,draft:false,mergeable:true,upToDate:true,rulesVerified:true,noBypass:true,inventoryComplete:true,files:['docs/public-copy/example.md'],rawRuns,rawChecks,required:[...policy.map(([context])=>({context,integrationId:15368})),{context:g.context,integrationId:g.appId}]};
 const evidence={head,base,repository:g.repository,prNumber:1,inventoryVerified:true,expected:policy.map(([name,workflowId])=>({workflowId,jobs:[name]})),workflowBlobs:policy.map(([,id,path])=>({path,head,base,baseBlob:blob,headBlob:blob})),protectedContentUnchanged:true,review:{head,base,kind:'automated',accepted:true,limitationsRecorded:true,rollbackVerified:true}};
 const state={snapshot,evidence};
 const record=(body,id=999)=>({id,name:g.context,app:{id:g.appId},head_sha:head,status:body.status,conclusion:body.conclusion});
 const args={prNumber:1,collect:async()=>{const x=structuredClone(state);change(x,++count);return x;},createCheck:async body=>{writes.push(body);const c=record(body);state.snapshot.rawChecks.push(c);return c;},updateCheck:async(id,body)=>{writes.push(body);const c=record(body,id);state.snapshot.rawChecks=state.snapshot.rawChecks.filter(x=>x.id!==id).concat(c);return c;}};
 return {args,writes,state};
}
test('publishes trusted exact-head success',async()=>{const h=harness();const r=await publishTrustedReleaseCheck(h.args);assert.equal(r.eligible,true);assert.equal(r.published,true);assert.equal(h.writes.length,1);assert.equal(h.writes[0].head_sha,head);});
test('failed CI publishes failure not success',async()=>{const h=harness(x=>x.snapshot.rawRuns[0].conclusion='failure');const r=await publishTrustedReleaseCheck(h.args);assert.equal(r.eligible,false);assert.equal(h.writes[0].conclusion,'failure');});
test('missing required gate blocks success',async()=>{const h=harness(x=>x.snapshot.required.pop());const r=await publishTrustedReleaseCheck(h.args);assert.equal(r.eligible,false);assert.equal(h.writes[0].conclusion,'failure');});
test('wrong repository never publishes',async()=>{const h=harness(x=>x.evidence.repository='other/repo');assert.equal((await publishTrustedReleaseCheck(h.args)).published,false);assert.equal(h.writes.length,0);});
test('wrong PR never publishes',async()=>{const h=harness(x=>x.evidence.prNumber=2);assert.equal((await publishTrustedReleaseCheck(h.args)).published,false);assert.equal(h.writes.length,0);});
test('changed CI before publication prevents success',async()=>{const h=harness((x,n)=>{if(n===2)x.snapshot.rawRuns[0].run_attempt=2;});assert.equal((await publishTrustedReleaseCheck(h.args)).published,false);assert.equal(h.writes.length,0);});
test('changed CI after publication revokes success',async()=>{const h=harness((x,n)=>{if(n===3)x.snapshot.rawRuns[0].run_attempt=2;});const r=await publishTrustedReleaseCheck(h.args);assert.equal(r.eligible,false);assert.equal(r.revoked,true);assert.deepEqual(h.writes.map(x=>x.conclusion),['success','failure']);});
test('API failure does not certify release',async()=>{const h=harness();h.args.createCheck=async()=>{throw Error('network');};assert.equal((await publishTrustedReleaseCheck(h.args)).eligible,false);});
test('spoofed check never accepted',async()=>{const h=harness(x=>x.snapshot.rawChecks.push({id:999,name:PRODUCTION_GATE.context,head_sha:head,app:{id:15368}}));assert.equal((await publishTrustedReleaseCheck(h.args)).eligible,false);assert.equal(h.writes.length,0);});
test('updates existing verified check without duplicate',async()=>{const h=harness();h.state.snapshot.rawChecks.push({id:999,name:PRODUCTION_GATE.context,head_sha:head,app:{id:6168033},status:'completed',conclusion:'failure'});assert.equal((await publishTrustedReleaseCheck(h.args)).eligible,true);assert.equal(h.writes.length,1);assert.equal('head_sha' in h.writes[0],false);});

function recoveryHarness({move=false,foreign=false,incomplete=false,network=false}={}){
 const g=PRODUCTION_GATE;let reads=0;const writes=[];
 const record={id:999,name:g.context,app:{id:foreign?15368:g.appId},head_sha:head,status:'completed',conclusion:'success'};
 const pr={number:1,state:'open',head:{sha:head,repo:{full_name:g.repository}},base:{sha:base,ref:'main',repo:{full_name:g.repository}}};
 return {writes,args:{prNumber:1,get:async path=>{if(network)throw Error('offline');if(path==='/pulls/1'){reads++;return move&&reads===2?{...pr,head:{...pr.head,sha:blob}}:pr;}return {total_count:incomplete?2:1,check_runs:[record]};},updateCheck:async(id,body)=>{writes.push({id,body});return {...record,...body};}}};
}
test('first collection failure invokes independent recovery',async()=>{const h=harness();const r=recoveryHarness();h.args.collect=async()=>{throw Error('expired attestation');};h.args.recoverCurrent=()=>revokeCurrentGate(r.args);const result=await publishTrustedReleaseCheck(h.args);assert.equal(result.eligible,false);assert.equal(result.revoked,true);assert.equal(r.writes.length,1);assert.equal(r.writes[0].body.conclusion,'failure');assert.equal(h.writes.length,0);});
test('recovery never modifies foreign app check',async()=>{const h=recoveryHarness({foreign:true});const r=await revokeCurrentGate(h.args);assert.equal(r.count,0);assert.equal(h.writes.length,0);});
test('recovery denies moved revision before writing',async()=>{const h=recoveryHarness({move:true});assert.equal((await revokeCurrentGate(h.args)).revoked,false);assert.equal(h.writes.length,0);});
test('recovery denies incomplete inventory',async()=>{const h=recoveryHarness({incomplete:true});assert.equal((await revokeCurrentGate(h.args)).revoked,false);assert.equal(h.writes.length,0);});
test('unreachable recovery reports failure, never claims revocation',async()=>{const h=recoveryHarness({network:true});assert.equal((await revokeCurrentGate(h.args)).revoked,false);assert.equal(h.writes.length,0);});

test('ambiguous own successes trigger independent recovery',async()=>{
 const h=harness();const g=PRODUCTION_GATE;
 for(const id of [998,999])h.state.snapshot.rawChecks.push({id,name:g.context,app:{id:g.appId},head_sha:head,status:'completed',conclusion:'success'});
 let called=0;h.args.recoverCurrent=async n=>{assert.equal(n,1);called++;return {revoked:true};};
 const r=await publishTrustedReleaseCheck(h.args);assert.equal(r.eligible,false);assert.equal(r.revoked,true);assert.equal(called,1);assert.equal(h.writes.length,0);
});
test('unverified create response triggers independent recovery',async()=>{
 const h=harness();h.args.createCheck=async()=>({id:999,head_sha:head});let called=0;h.args.recoverCurrent=async()=>{called++;return {revoked:true};};
 const r=await publishTrustedReleaseCheck(h.args);assert.equal(r.eligible,false);assert.equal(r.revoked,true);assert.equal(called,1);
});
test('independent recovery failure is not masked by single-check revocation',async()=>{
 const h=harness((x,n)=>{if(n===3)x.snapshot.rawRuns[0].run_attempt=2;});
 h.args.recoverCurrent=async()=>({revoked:false});
 const r=await publishTrustedReleaseCheck(h.args);assert.equal(r.eligible,false);assert.equal(r.revoked,false);assert.deepEqual(h.writes.map(x=>x.conclusion),['success','failure']);
});
test('recovery requests all check records including historical duplicates',async()=>{
 const h=recoveryHarness();const get=h.args.get;let sawAll=false;h.args.get=async path=>{if(path.includes('check-runs'))sawAll=path.includes('filter=all');return get(path);};
 assert.equal((await revokeCurrentGate(h.args)).revoked,true);assert.equal(sawAll,true);
});
