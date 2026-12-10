import test from "node:test";
import assert from "node:assert/strict";
import {createIntegratedVault} from "./reflect-integrated-vault.mjs";
function runLifecycleCases(make){
 return (async()=>{
 const assert=x=>{if(!x)throw Error("vault facade lifecycle assertion")};
 const reject=async f=>{let ok=false;try{await f()}catch{ok=true}assert(ok)};
 const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
 let n=0;const test=async f=>{await f();n++};
 function fixture(){
  const auth={authenticated:true,entitled:true,vaultId:"fictional-v",sessionId:"fictional-s"};
  let provisionGate=null,recoveryGate=null,operationGate=null,record=null,serial=0,writes=0,locked=0,discards=0;
  let throwCleanup=false;
  const wait=async value=>{if(operationGate)await operationGate.promise;return value};
  const v=make({crypto:{},db:{},readAccount:()=>auth,
   provision:async()=>{if(provisionGate)await provisionGate.promise;return {recoveryCode:"fictional-code-"+(++serial),vaultKey:{},record:{fictional:true}}},
   recover:async()=>{if(recoveryGate)await recoveryGate.promise;return {}},
   seal:async()=>{},open:async()=>{},
   makeStore:()=>({saveRecovery:r=>{record=r;writes++},getRecovery:()=>record,list:()=>({items:[]}),remove:()=>({deleted:true}),lock:()=>{locked++}}),
   makeJournal:()=>({lock:()=>{if(throwCleanup)throw Error("fixture cleanup")},begin:()=>({action:e=>e,save:async()=>wait({recordVersion:1}),discard:()=>{discards++;if(throwCleanup)throw Error("fixture cleanup")}}),read:async()=>wait({text:"fictional"}),reportSource:async o=>wait({unlocked:true,weekStart:o.weekStart,entries:[]}),history:async()=>wait({timeline:[]}),weekly:async()=>wait({entryCount:0}),memories:async()=>wait({items:[]}),period:async()=>wait({}),signatures:async()=>wait({}),keepsakeSource:async()=>wait({entries:[]})}),
   journalDependencies:{}});
  const enroll=async()=>{const p=await v.prepareEnrollment();await v.confirmEnrollment({...p,confirmed:true});return p};
  return {v,auth,enroll,get writes(){return writes},get locked(){return locked},get discards(){return discards},delayProvision(){return provisionGate=deferred()},delayRecovery(){return recoveryGate=deferred()},delayOperation(){return operationGate=deferred()},breakCleanup(){throwCleanup=true}};
 }
 await test(async()=>{const x=fixture();assert(!x.v.status().unlocked&&!x.v.status().enrollmentPending);await reject(()=>x.v.cancelEnrollment())});
 await test(async()=>{const x=fixture();const p=await x.v.prepareEnrollment();assert(x.v.status().enrollmentPending&&!JSON.stringify(x.v.status()).includes(p.recoveryCode));assert(x.v.cancelEnrollment().cancelled&&!x.v.status().enrollmentPending);await reject(()=>x.v.confirmEnrollment({...p,confirmed:true}));assert(x.writes===0)});
 await test(async()=>{const x=fixture();const p=await x.v.prepareEnrollment();x.v.cancelEnrollment();const q=await x.v.prepareEnrollment();assert(p.recoveryCode!==q.recoveryCode);await reject(()=>x.v.confirmEnrollment({...p,confirmed:true}));await x.v.confirmEnrollment({...q,confirmed:true});assert(x.writes===1&&x.v.status().unlocked)});
 await test(async()=>{const x=fixture(),g=x.delayProvision(),p=x.v.prepareEnrollment();assert(x.v.status().busy);await reject(()=>x.v.cancelEnrollment());x.auth.entitled=false;g.resolve();await reject(()=>p);assert(!x.v.status().enrollmentPending&&x.writes===0)});
 await test(async()=>{const x=fixture();const p=await x.v.prepareEnrollment();x.auth.entitled=false;assert(!x.v.status().enrollmentPending);x.auth.entitled=true;await reject(()=>x.v.confirmEnrollment({...p,confirmed:true}));assert(x.writes===0)});
 await test(async()=>{const x=fixture(),g=x.delayProvision(),p=x.v.prepareEnrollment();x.v.lock();g.resolve();await reject(()=>p);await reject(()=>x.v.status());assert(x.writes===0)});
 await test(async()=>{const x=fixture(),g=x.delayProvision(),p=x.v.prepareEnrollment();x.auth.sessionId="other";g.resolve();await reject(()=>p);await reject(()=>x.v.status());assert(x.writes===0)});
 await test(async()=>{const x=fixture();await reject(()=>x.v.reportSource({weekStart:"2026-12-07"}));await x.enroll();const s=await x.v.reportSource({weekStart:"2026-12-07"});assert(s.unlocked&&s.weekStart==="2026-12-07")});
 await test(async()=>{const x=fixture();await x.enroll();x.auth.entitled=false;assert(x.v.status().unlocked&&!x.v.status().entitled);assert((await x.v.reportSource({weekStart:"2026-12-07"})).unlocked)});
 await test(async()=>{const x=fixture();await x.enroll();const g=x.delayOperation(),p=x.v.read("a");x.auth.sessionId="other";g.resolve();await reject(()=>p);await reject(()=>x.v.status())});
 await test(async()=>{const x=fixture();await x.enroll();const g=x.delayOperation(),p=x.v.reportSource({weekStart:"2026-12-07"});x.v.lock();g.resolve();await reject(()=>p)});
 await test(async()=>{const x=fixture();await x.enroll();const g=x.delayOperation(),p=x.v.keepsakeSource({selectedIds:["a"]});x.auth.authenticated=false;g.resolve();await reject(()=>p);await reject(()=>x.v.status())});
 await test(async()=>{const x=fixture();await x.enroll();const d=x.v.begin({});const g=x.delayOperation(),p=d.save(1);x.v.lock();g.resolve();await reject(()=>p);assert(x.discards===1)});
 await test(async()=>{const x=fixture();const g=x.delayRecovery(),p=x.v.unlock({recoveryCode:"fixture"});x.v.lock();g.resolve();await reject(()=>p);await reject(()=>x.v.status())});
 await test(async()=>{const x=fixture();await x.enroll();x.v.begin({});x.v.begin({});x.breakCleanup();x.v.lock();assert(x.discards===2&&x.locked===1);await reject(()=>x.v.status())});
 await test(async()=>{const x=fixture();await x.enroll();await reject(()=>x.v.cancelEnrollment());assert(x.v.status().unlocked)});
 return n;
 })();
}
test("16 fixture-based facade lifecycle cases",async()=>assert.equal(await runLifecycleCases(createIntegratedVault),16));
