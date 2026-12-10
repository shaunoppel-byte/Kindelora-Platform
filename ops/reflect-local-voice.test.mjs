import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalVoice} from './reflect-local-voice.mjs';
async function runCases(make){
 const assert=x=>{if(!x)throw Error("assertion failed")};const rejects=async f=>{let ok=false;try{await f()}catch{ok=true}assert(ok)};let n=0;const test=async f=>{await f();n++};
 const setup=({availability="available",local=true,remoteOnly=false}={})=>{
  let rec,utterance,cancelCount=0,availableArgs,startCount=0;let timers=new Map(),seq=0;
  class R{static async available(o){availableArgs=o;return availability}constructor(){rec=this;if(local)this.processLocally=false}start(){startCount++}stop(){}abort(){cancelCount++}}
  class U{constructor(text){this.text=text;utterance=this}}
  const synthesis={speaking:false,pending:false,getVoices:()=>[{lang:"en-US",localService:false},...(!remoteOnly?[{lang:"en-US",localService:true}]:[])],speak(){},cancel(){cancelCount++}};
  const voice=make({Recognition:R,SpeechUtterance:U,synthesis,setTimer:f=>{timers.set(++seq,f);return seq},clearTimer:i=>timers.delete(i)});
  const o={lang:"en-US",consent:true,stationary:true};
  const emit=(...parts)=>rec.onresult({results:parts.map(s=>({0:{transcript:s},isFinal:true}))});
  return {voice,o,synthesis,emit,rec:()=>rec,u:()=>utterance,cancelCount:()=>cancelCount,availableArgs:()=>availableArgs,startCount:()=>startCount,timeout:()=>[...timers.values()].forEach(f=>f())};
 };
 await test(async()=>{const x=setup();const h=await x.voice.start(x.o);assert(x.rec().processLocally===true&&x.availableArgs().processLocally===true);x.emit("One","two");const p=h.stop();x.rec().onend();assert(await p==="One two")});
 await test(async()=>{const x=setup();const h=await x.voice.start(x.o);x.emit("First");x.emit("First","second");x.rec().onend();assert(await h.result==="First second")});
 await test(async()=>{const x=setup({availability:"downloadable"});await rejects(()=>x.voice.start(x.o));assert(x.startCount()===0)});
 await test(async()=>{const x=setup({local:false});await rejects(()=>x.voice.start(x.o));assert(x.startCount()===0)});
 await test(async()=>{const x=setup();await rejects(()=>x.voice.start({...x.o,consent:false}));await rejects(()=>x.voice.start({...x.o,stationary:false}));assert(x.startCount()===0)});
 await test(async()=>{const x=setup();const h=await x.voice.start(x.o);x.emit("partial");h.cancel();await rejects(()=>h.result);assert(x.cancelCount()===1&&x.rec().onresult===null)});
 await test(async()=>{const x=setup();const h=await x.voice.start(x.o);x.rec().onerror({error:"network"});await rejects(()=>h.result);assert(x.cancelCount()===1&&x.startCount()===1)});
 await test(async()=>{const x=setup();const h=await x.voice.start(x.o);x.rec().onend();await rejects(()=>h.result)});
 await test(async()=>{const x=setup();const h=await x.voice.start(x.o);x.emit("x".repeat(20001));await rejects(()=>h.result)});
 await test(async()=>{const x=setup();const h=await x.voice.start(x.o);x.timeout();await rejects(()=>h.result);assert(x.cancelCount()===1)});
 await test(async()=>{const x=setup();const h=await x.voice.start(x.o);h.stop();x.timeout();await rejects(()=>h.result)});
 await test(async()=>{const x=setup();const p=x.voice.start(x.o);x.voice.lock();await rejects(()=>p);assert(x.startCount()===0)});
 await test(async()=>{const x=setup();const h=await x.voice.start(x.o);await rejects(()=>x.voice.start(x.o));await rejects(()=>x.voice.playback({...x.o,text:"fixture",revision:1}));x.voice.lock();await rejects(()=>h.result)});
 await test(async()=>{const x=setup();const h=x.voice.playback({...x.o,text:"Exact words 🌿",revision:2});assert(x.u().voice.localService===true&&x.u().text==="Exact words 🌿");x.u().onend();const r=await h.result;assert(r.revision===2&&r.completed===true&&r.method==="listen")});
 await test(async()=>{const x=setup({remoteOnly:true});await rejects(()=>x.voice.playback({...x.o,text:"fixture",revision:1}));assert(!x.u())});
 await test(async()=>{const x=setup();await rejects(()=>x.voice.playback({...x.o,lang:"af-ZA",text:"fixture",revision:1}));assert(!x.u())});
 await test(async()=>{const x=setup();const h=x.voice.playback({...x.o,text:"fixture",revision:1});h.cancel();await rejects(()=>h.result);assert(x.cancelCount()===1)});
 await test(async()=>{const x=setup();const h=x.voice.playback({...x.o,text:"fixture",revision:1});x.voice.lock();await rejects(()=>h.result);await rejects(()=>x.voice.playback({...x.o,text:"new",revision:2}))});
 await test(async()=>{const x=setup();const h=x.voice.playback({...x.o,text:"fixture",revision:1});x.u().onerror();await rejects(()=>h.result)});
 await test(async()=>{const x=setup();x.synthesis.speaking=true;await rejects(()=>x.voice.playback({...x.o,text:"fixture",revision:1}));assert(!x.u())});
 await test(async()=>{const x=setup();const h=x.voice.playback({...x.o,text:"fixture",revision:1});x.timeout();await rejects(()=>h.result)});
 return n;
}
test('21 local recognition and exact playback adapter cases',async()=>assert.equal(await runCases(createLocalVoice),21));
