import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifyWorkflowCoverage} from './gp23-workflow-coverage.mjs';
function fixtures(verify) {
  const b="a".repeat(40),h="b".repeat(40),x="c".repeat(40),y="d".repeat(40);
  const f=".github/workflows/test.yml",g=".github/workflows/scheduled.yml";
  const good={base:b,head:h,baseTree:{revision:b,truncated:false,entries:[{path:f,blob:x,type:"blob",mode:"100644"},{path:g,blob:y,type:"blob",mode:"100644"}]},headTree:{revision:h,truncated:false,entries:[{path:f,blob:x,type:"blob",mode:"100644"},{path:g,blob:y,type:"blob",mode:"100644"}]},manifest:{base:b,head:h,entries:[{path:f,baseBlob:x,headBlob:x,workflowId:11,disposition:"required",reason:"PR test",requiredJobs:["test"],allowedSkippedJobs:["conditional"]},{path:g,baseBlob:y,headBlob:y,workflowId:12,disposition:"not-applicable",reason:"schedule only"}]},runs:[{id:21,workflow_id:11,path:f,head_sha:h,event:"pull_request",status:"completed",conclusion:"success",run_attempt:1}],jobsByRun:[{runId:21,attempt:1,complete:true,total:2,jobs:[{id:31,name:"test",status:"completed",conclusion:"success"},{id:32,name:"conditional",status:"completed",conclusion:"skipped"}]}]};
  const cases=[
    ["complete",true,()=>{}],
    ["missing input",false,()=>null],
    ["stale base",false,o=>{o.manifest.base=h}],
    ["truncated tree",false,o=>{o.headTree.truncated=true}],
    ["missing workflow",false,o=>{o.manifest.entries.pop()}],
    ["duplicate manifest",false,o=>{o.manifest.entries.push(o.manifest.entries[0])}],
    ["wrong blob",false,o=>{o.manifest.entries[0].headBlob=y}],
    ["wrong disposition",false,o=>{o.manifest.entries[0].disposition="removed"}],
    ["missing reason",false,o=>{o.manifest.entries[0].reason=""}],
    ["duplicate identity",false,o=>{o.manifest.entries[1].workflowId=11}],
    ["empty job scope",false,o=>{o.manifest.entries[0].requiredJobs=[]}],
    ["missing run",false,o=>{o.runs=[];o.jobsByRun=[]}],
    ["wrong event",false,o=>{o.runs[0].event="push"}],
    ["wrong revision",false,o=>{o.runs[0].head_sha=b}],
    ["failed run",false,o=>{o.runs[0].conclusion="failure"}],
    ["pending run",false,o=>{o.runs[0].status="in_progress"}],
    ["unexpected workflow",false,o=>{o.runs[0].workflow_id=12}],
    ["duplicate run",false,o=>{o.runs.push(o.runs[0])}],
    ["wrong attempt",false,o=>{o.jobsByRun[0].attempt=2}],
    ["incomplete jobs",false,o=>{o.jobsByRun[0].complete=false}],
    ["missing job",false,o=>{o.jobsByRun[0].jobs.shift();o.jobsByRun[0].total=1}],
    ["skipped required",false,o=>{o.jobsByRun[0].jobs[0].conclusion="skipped"}],
    ["failed conditional",false,o=>{o.jobsByRun[0].jobs[1].conclusion="failure"}],
    ["unexpected job",false,o=>{o.jobsByRun[0].jobs[1].name="unknown"}],
    ["duplicate job",false,o=>{o.jobsByRun[0].jobs[1].id=31}],
    ["wrong total",false,o=>{o.jobsByRun[0].total=3}],
    ["removed workflow reviewed",true,o=>{o.headTree.entries.pop();Object.assign(o.manifest.entries[1],{headBlob:null,workflowId:null,disposition:"removed"})}],
    ["added workflow omitted",false,o=>{o.headTree.entries.push({path:".github/workflows/new.yml",blob:x,type:"blob",mode:"100644"})}]
  ];
  return cases.map(([name,want,mutate])=>{const o=JSON.parse(JSON.stringify(good));const modified=mutate(o);const result=verify(modified===null?null:o);return {name,pass:result.verified===want}});
}
for(const r of fixtures(verifyWorkflowCoverage))test(r.name,()=>assert.equal(r.pass,true));
