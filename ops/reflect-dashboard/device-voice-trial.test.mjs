import test from "node:test";
import assert from "node:assert/strict";
import {createDeviceVoiceTrial} from "./device-voice-trial.mjs";
import {createLocalVoice} from "../reflect-local-voice.mjs";
import {createVoiceJournalController} from "../reflect-voice-journal-controller.mjs";
import {start,transition} from "../reflect-review-prototype.mjs";
async function runCases(make,makeVoice,makeController,start,transition){
 const assert=x=>{if(!x)throw Error("device trial assertion")},reject=async f=>{let ok=false;try{await f()}catch{ok=true}assert(ok)};let n=0;const test=async f=>{await f();n++};
 const setup=({availability="available",local=true,remoteOnly=false}={})=>{
 let rec,u,starts=0,speaks=0,localEnv=true,seq=0;const timers=new Map();
 class R{static async available(){return availability}constructor(){rec=this;if(local)this.processLocally=false}start(){starts++}stop(){}abort(){}}
 class U{constructor(text){this.text=text;u=this}}
 const synth={speaking:false,pending:false,getVoices:()=>[{lang:"en-US",localService:false},...(!remoteOnly?[{lang:"en-US",localService:true}]:[])],speak(){speaks++},cancel(){}};
 const d=make({makeVoice:()=>makeVoice({Recognition:R,SpeechUtterance:U,synthesis:synth,setTimer:f=>{timers.set(++seq,f);return seq},clearTimer:i=>timers.delete(i)}),makeController,start,transition,environment:()=>localEnv});
 const o={consent:true,stationary:true,sampleOnly:true},settle=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
 return {d,o,settle,rec:()=>rec,u:()=>u,starts:()=>starts,speaks:()=>speaks,unsafe:()=>{localEnv=false},emit:text=>rec.onresult({results:[{0:{transcript:text},isFinal:true}]})};
 };
 await test(async()=>{const x=setup();await reject(()=>x.d.capture(x.o));assert(x.starts()===0)});
 await test(async()=>{const x=setup({availability:"downloadable"});assert(await x.d.check()===false);await reject(()=>x.d.capture(x.o));assert(x.starts()===0)});
 await test(async()=>{const x=setup();await x.d.check();for(const k of ["consent","stationary","sampleOnly"])await reject(()=>x.d.capture({...x.o,[k]:false}));assert(x.starts()===0)});
 await test(async()=>{const x=setup({local:false});await x.d.check();await reject(()=>x.d.capture(x.o));assert(x.starts()===0)});
 await test(async()=>{const x=setup();await x.d.check();const p=x.d.capture(x.o);await x.settle();assert(x.rec().processLocally&&x.starts()===1);x.emit("Fictional test words");const stop=x.d.stop();x.rec().onend();await stop;await p;assert(x.d.snapshot().candidate==="Fictional test words"&&x.d.snapshot().text==="");x.d.accept("replace");assert(x.d.snapshot().text==="Fictional test words")});
 await test(async()=>{const x=setup();x.d.useSample();await x.d.check();const p=x.d.capture(x.o);await x.settle();x.emit("Sample");x.rec().onend();await p;x.d.discard();assert(x.d.snapshot().text===x.d.phrase&&x.d.snapshot().candidate===null)});
 await test(async()=>{const x=setup();x.d.useSample();await reject(()=>x.d.approve());x.d.read();x.d.approve();assert(x.d.snapshot().phase==="approved"&&!Object.hasOwn(x.d,"save"));x.d.useSample();assert(x.d.snapshot().phase==="draft")});
 await test(async()=>{const x=setup();x.d.useSample();const p=x.d.listen(x.o);assert(x.u().voice.localService&&x.u().text===x.d.phrase);x.u().onend();await p;assert(x.d.snapshot().phase==="reviewed"&&x.speaks()===1)});
 await test(async()=>{const x=setup({remoteOnly:true});x.d.useSample();await reject(()=>x.d.listen(x.o));assert(x.speaks()===0&&x.d.snapshot().phase==="draft")});
 await test(async()=>{const x=setup();await x.d.check();const p=x.d.capture(x.o);await x.settle();x.d.cancel();await reject(()=>p);assert(x.d.snapshot().candidate===null)});
 await test(async()=>{const x=setup();await x.d.check();const p=x.d.capture(x.o);await x.settle();x.d.close();await reject(()=>p);assert(x.d.snapshot().closed&&x.d.snapshot().text==="")});
 await test(async()=>{const x=setup();x.d.useSample();x.unsafe();await reject(()=>x.d.listen(x.o));assert(x.d.snapshot().closed&&x.speaks()===0)});
 await test(async()=>{const x=setup();x.d.useSample();const p=x.d.listen(x.o);x.d.close();await reject(()=>p);assert(x.d.snapshot().closed)});
 return n;
}
test("13 device voice trial fixture cases",async()=>assert.equal(await runCases(createDeviceVoiceTrial,createLocalVoice,createVoiceJournalController,start,transition),13));
