import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluateFounderRelease} from './founder-release-preflight.mjs';
function fixture(){
 const repository="shaunoppel-byte/Kindelora-Platform",pr=1411,head="a".repeat(40),base="b".repeat(40),binding={repository,pr,head,base};
 const required=["validate","secure-login","server-validation","zero-cost-guard"].map(context=>({context,integrationId:15368}));
 const checks=required.map((x,i)=>({name:x.context,appId:15368,id:i+1,head,status:"completed",conclusion:"success"}));
 checks.push({name:"conditional",appId:15368,id:5,head,status:"completed",conclusion:"success"});
 const runs=[{id:100,head,status:"completed",conclusion:"success",attempt:1}];
 const first={...binding,main:base,open:true,draft:false,mergeable:true,upToDate:true,conversationsResolved:true,rulesVerified:true,noBypass:true,permanentRuleId:29143573,temporaryLockActive:false,nativeAutoMerge:false,inventoryComplete:true,files:["wellbeing/reflect.html"],required,checks,runs};
 return {first,second:JSON.parse(JSON.stringify(first)),approval:{...binding,scopeVerified:true},review:{...binding,accepted:true,kind:"automated",rollbackVerified:true,limitationsRecorded:true,protectedPathsVerified:true},ci:{...binding,eligible:true,inventoryVerified:true,runIds:[100],checkIds:[1,2,3,4,5]},cutover:{verified:true,ownerAcceptedResidualRisk:true}};
}
const cases=[
["eligible synthetic release",x=>{},true],
["active lock",x=>x.first.temporaryLockActive=true,false],
["failed conditional CI",x=>x.first.checks[4].conclusion="failure",false],
["missing conditional check",x=>{x.first.checks.pop();x.second.checks.pop()},false],
["pending workflow",x=>x.first.runs[0].status="in_progress",false],
["stale head",x=>x.second.head="c".repeat(40),false],
["changed base",x=>x.second.main="c".repeat(40),false],
["unresolved conversation",x=>x.first.conversationsResolved=false,false],
["wrong required source",x=>x.first.checks[0].appId=99,false],
["missing founder approval",x=>x.approval=null,false],
["stale founder approval",x=>x.approval.head="c".repeat(40),false],
["missing rollback",x=>x.review.rollbackVerified=false,false],
["unverified inventory",x=>x.ci.inventoryVerified=false,false],
["changed run attempt",x=>x.second.runs[0].attempt=2,false],
["transition not validated",x=>x.cutover.verified=false,false],
["risk not accepted",x=>x.cutover.ownerAcceptedResidualRisk=false,false],
["native auto merge",x=>x.first.nativeAutoMerge=true,false],
["missing baseline",x=>x.first.required.pop(),false],
["duplicate check",x=>x.first.checks.push(x.first.checks[0]),false],
["draft",x=>x.first.draft=true,false]
];
for(const [name,mutate,want] of cases)test(name,()=>{const x=fixture();mutate(x);assert.equal(evaluateFounderRelease(x).eligible,want);});
