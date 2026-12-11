import test from "node:test";
import assert from "node:assert/strict";
import {createLocalVoice} from "./reflect-local-voice.mjs";
function runProbeCases(make){return (async()=>{
 const assert=x=>{if(!x)throw Error("probe assertion")};const rejects=async f=>{let ok=false;try{await f()}catch{ok=true}assert(ok)};let n=0;const test=async f=>{await f();n++};
 function fixture(){let release,starts=0,seq=0;const timers=new Map();const wait=new Promise(r=>release=r);
 class R{static available(){return wait}constructor(){this.processLocally=false}start(){starts++}abort(){}}
 const v=make({Recognition:R,setTimer:(f,n)=>{timers.set(++seq,{f,n});return seq},clearTimer:i=>timers.delete(i)});
 return {v,release,starts:()=>starts,timers,expire:()=>[...timers.values()].forEach(x=>x.f())}}
 await test(async()=>{const x=fixture(),p=x.v.available("en-US");assert([...x.timers.values()].some(t=>t.n===15000));x.expire();assert(await p===false&&x.timers.size===0);x.release("available");assert(x.starts()===0)});
 await test(async()=>{const x=fixture(),p=x.v.available("en-US");x.v.lock();assert(await p===false&&x.timers.size===0);x.release("available");assert(await x.v.available("en-US")===false)});
 await test(async()=>{const x=fixture(),p=x.v.start({lang:"en-US",consent:true,stationary:true});x.expire();await rejects(()=>p);x.release("available");assert(x.starts()===0&&x.timers.size===0)});
 await test(async()=>{const x=fixture(),p=x.v.available("en-US");x.release("available");assert(await p===true&&x.timers.size===0)});
 return n;
})()}
test("4 readiness timeout and cancellation cases",async()=>assert.equal(await runProbeCases(createLocalVoice),4));
