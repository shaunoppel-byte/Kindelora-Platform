import test from "node:test";
import assert from "node:assert/strict";
import {createVaultOnboardingDemo,createFictionalVaultFactory} from "./vault-demo.mjs";
import {createIntegratedVault} from "../reflect-integrated-vault.mjs";
async function runCases(make,makeFactory,makeFacade){
 const assert=x=>{if(!x)throw Error("onboarding assertion")},reject=async f=>{let ok=false;try{await f()}catch{ok=true}assert(ok)};let n=0;const test=async f=>{await f();n++};const newDemo=()=>make({makeVault:makeFactory(makeFacade)});
 async function enrolled(d){await d.prepare();d.acknowledge({confirmed:true});await d.confirm()}
 await test(async()=>{const d=newDemo();assert(d.snapshot().phase==="welcome"&&d.snapshot().sampleCode===null)});
 await test(async()=>{const d=newDemo();await d.prepare();assert(d.snapshot().phase==="confirm"&&d.snapshot().sampleCode==="DEMO-ONLY-NOT-A-KEY"&&!d.snapshot().acknowledged)});
 await test(async()=>{const d=newDemo();await reject(()=>d.confirm());await reject(()=>d.recover({confirmed:true}))});
 await test(async()=>{const d=newDemo();await d.prepare();await reject(()=>d.confirm());assert(d.snapshot().phase==="confirm")});
 await test(async()=>{const d=newDemo();await d.prepare();d.acknowledge({confirmed:true});d.acknowledge({confirmed:false});await reject(()=>d.confirm())});
 await test(async()=>{const d=newDemo();await enrolled(d);assert(d.snapshot().phase==="unlocked"&&d.snapshot().sampleCode===null);await reject(()=>d.prepare())});
 await test(async()=>{const d=newDemo();await d.prepare();d.cancel();assert(d.snapshot().phase==="welcome"&&d.snapshot().sampleCode===null);await reject(()=>d.confirm());await enrolled(d)});
 await test(async()=>{const d=newDemo();await reject(()=>d.lock());await reject(()=>d.cancel());await reject(()=>d.acknowledge({confirmed:true}))});
 await test(async()=>{const d=newDemo();await enrolled(d);d.lock();assert(d.snapshot().phase==="locked");await reject(()=>d.recover({confirmed:false}));await d.recover({confirmed:true});assert(d.snapshot().phase==="unlocked")});
 await test(async()=>{const d=newDemo();await enrolled(d);d.lock();await d.recover({confirmed:true});d.lock();await d.recover({confirmed:true});assert(d.snapshot().phase==="unlocked")});
 await test(async()=>{const d=newDemo();const p=d.prepare();await reject(()=>d.prepare());await p});
 await test(async()=>{const d=newDemo();const p=d.prepare();d.close();await reject(()=>p);assert(d.snapshot().phase==="closed"&&d.snapshot().sampleCode===null)});
 await test(async()=>{const d=newDemo();await d.prepare();d.close();await reject(()=>d.confirm());assert(d.snapshot().sampleCode===null)});
 await test(async()=>{const d=newDemo();await enrolled(d);d.close();await reject(()=>d.lock());assert(d.snapshot().phase==="closed")});
 await test(async()=>{const d=newDemo();await enrolled(d);d.lock();const p=d.recover({confirmed:true});d.close();await reject(()=>p);assert(d.snapshot().phase==="closed")});
 await test(async()=>{const d=newDemo();await d.prepare();await reject(()=>d.acknowledge({confirmed:"yes"}));assert(!d.snapshot().acknowledged)});
 return n;
}
test("16 fictional onboarding lifecycle cases",async()=>assert.equal(await runCases(createVaultOnboardingDemo,createFictionalVaultFactory,createIntegratedVault),16));
