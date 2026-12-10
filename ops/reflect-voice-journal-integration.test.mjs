import test from "node:test";
import assert from "node:assert/strict";
import {createVoiceJournalController as make} from "./reflect-voice-journal-controller.mjs";
import {createLocalVoice as makeLocalVoice} from "./reflect-local-voice.mjs";
import {createSyntheticJournalClient as makeJournal} from "./reflect-journal-client.mjs";
import {start,transition} from "./reflect-review-prototype.mjs";
import {createSyntheticEnvelopeStore as storeFactory} from "./reflect-envelope-store.mjs";
import {buildSyntheticHistory as buildHistory} from "./reflect-history-preview.mjs";
import {buildWeeklyPreview} from "./reflect-weekly-preview.mjs";
async function combined({make,makeLocalVoice,makeJournal,storeFactory,start,transition,buildHistory,buildWeeklyPreview}){
 const assert=x=>{if(!x)throw Error("combined assertion failed")};const rejects=async f=>{let ok=false;try{await f()}catch{ok=true}assert(ok)};
 const setup=()=>{
  const auth={authenticated:true,unlocked:true,entitled:true,sessionId:"s",vaultId:"v"},store=storeFactory({readAuthority:()=>auth});
  let seq=0;const payloads=new Map();
  const sealPayload=async(s,p)=>{const ciphertext=(++seq).toString(16).padStart(40,"0");payloads.set(ciphertext,{s:JSON.stringify(s),p});return Object.freeze({version:1,algorithm:"AES-256-GCM",...s,iv:"01".repeat(12),ciphertext})};
  const openPayload=async(s,e)=>{const v=payloads.get(e.ciphertext);if(!v||v.s!==JSON.stringify(s))throw Error("fixture mismatch");return v.p};
  const journal=makeJournal({readAuthority:()=>auth,store,sealPayload,openPayload,start,transition,buildHistory,buildWeeklyPreview});
  let rec,u,aborted=0;class R{static async available(){return "available"}constructor(){rec=this;this.processLocally=false}start(){}stop(){}abort(){aborted++}}class U{constructor(text){this.text=text;u=this}}
  const synthesis={speaking:false,pending:false,getVoices:()=>[{lang:"en-US",localService:true}],speak(){},cancel(){}};
  const makeVoice=()=>makeLocalVoice({Recognition:R,SpeechUtterance:U,synthesis,setTimer:()=>1,clearTimer:()=>{}});
  const c=make({draft:journal.begin({entryId:"e",localDate:"2026-12-10"}),makeVoice});
  const options={lang:"en-US",stationary:true,consent:true};
  const capture=async()=>{const p=c.capture(options);for(let i=0;i<8;i++)await Promise.resolve();assert(rec.processLocally===true);rec.onresult({results:[{0:{transcript:"Spoken"},isFinal:true}]});const stop=c.stopCapture();rec.onend();await stop;return p};
  const listen=async()=>{const p=c.listen(options);assert(u.text===c.snapshot().text&&u.voice.localService===true);u.onend();return p};
  const approve=()=>c.approve({revision:c.snapshot().draftRevision,confirmed:true});const save=()=>c.save({revision:c.snapshot().draftRevision,confirmed:true});
  return {c,auth,store,journal,options,capture,listen,approve,save,aborted:()=>aborted,u:()=>u};
 };
 let n=0;
 {const x=setup();x.c.edit("Written");const r=await x.capture();assert(r.candidate==="Spoken"&&r.activity===null&&x.store.list().items.length===0);x.c.acceptTranscript({mode:"append",confirmed:true});await x.listen();await rejects(x.save);x.approve();await x.save();assert((await x.journal.read("e")).text==="Written\nSpoken");assert(!JSON.stringify(x.store.get("e")).includes("Spoken"));n++}
 {const x=setup();x.c.edit("First");await x.listen();x.c.edit("Second");await rejects(x.approve);await rejects(x.save);assert(x.store.list().items.length===0);n++}
 {const x=setup();const pending=x.c.capture(x.options);for(let i=0;i<8;i++)await Promise.resolve();x.c.lock();await rejects(()=>pending);assert(x.aborted()===1&&x.c.snapshot().text===""&&x.store.list().items.length===0);n++}
 {const x=setup();x.c.edit("Text");await x.listen();x.approve();x.auth.unlocked=false;await rejects(x.save);assert(x.c.snapshot().phase==="closed");n++}
 {const x=setup();x.c.edit("First");const p=x.c.listen(x.options);const late=x.u().onend;x.c.edit("Second");late();await rejects(()=>p);assert(x.c.snapshot().phase==="draft"&&x.store.list().items.length===0);n++}
 return n;
}
test("five combined adapter and journal cases with browser and crypto doubles",async()=>assert.equal(await combined({make,makeLocalVoice,makeJournal,storeFactory,start,transition,buildHistory,buildWeeklyPreview}),5));