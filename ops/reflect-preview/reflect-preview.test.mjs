import test from "node:test";
import assert from "node:assert/strict";
import {mountSyntheticPreview,createPreviewVoice} from "./reflect-preview-ui.mjs";
import {createVoiceJournalController} from "../reflect-voice-journal-controller.mjs";
import {start,transition} from "../reflect-review-prototype.mjs";
async function runPreviewCases(mount,makeVoice,makeController,start,transition){
 const assert=x=>{if(!x)throw Error("UI assertion failed")};let n=0;const test=async f=>{await f();n++};
 const setup=(initiallyHidden=false)=>{
  const ids=["draft","candidate","candidate-panel","sample-one","sample-two","capture","stop","cancel-voice","append","replace","discard-transcript","listen","read","approve","save","lock","status","phase","count"];
  const e=Object.fromEntries(ids.map(id=>[id,{value:"",textContent:"",disabled:true,hidden:false,events:{},addEventListener(n,f){this.events[n]=f}}]));
  const de={},we={};const doc={hidden:initiallyHidden,getElementById:id=>e[id.slice(3)],addEventListener:(n,f)=>de[n]=f};const win={addEventListener:(n,f)=>we[n]=f};
  let state=start(),saved=0;const draft={action:event=>{state=transition(state,event);return {phase:state.phase,draftRevision:state.revision,text:state.text}},save:async revision=>{state=transition(state,{type:"handoff",revision});saved++;return {recordVersion:1}},discard:()=>{state=null}};
  const c=makeController({draft,makeVoice});
  mount(doc,win,c);
  const click=id=>e[id].events.click();
  const settle=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
  return {e,click,settle,doc,de,we,saved:()=>saved,c};
 };
 await test(async()=>{const x=setup();assert(x.e.save.disabled&&x.e.approve.disabled&&x.e.read.disabled&&!x.e["sample-one"].disabled&&x.e["candidate-panel"].hidden)});
 await test(async()=>{const x=setup();x.click("sample-one");assert(x.e.draft.value.startsWith("Synthetic example")&&!x.e.read.disabled&&x.e.approve.disabled)});
 await test(async()=>{const x=setup();x.click("sample-one");x.click("read");assert(!x.e.approve.disabled&&x.e.save.disabled);x.click("approve");assert(!x.e.save.disabled&&x.saved()===0);x.click("save");await x.settle();assert(x.saved()===1&&x.e.draft.value===""&&x.e.save.disabled&&x.e.status.textContent.includes("simulated"))});
 await test(async()=>{const x=setup();x.click("sample-one");x.click("read");x.click("approve");x.click("sample-two");assert(x.e.approve.disabled&&x.e.save.disabled&&x.e.phase.textContent==="Draft")});
 await test(async()=>{const x=setup();x.click("sample-one");x.click("capture");await x.settle();assert(!x.e.stop.disabled&&x.e.read.disabled);x.click("stop");await x.settle();assert(!x.e["candidate-panel"].hidden&&x.e.candidate.textContent.startsWith("Synthetic transcript")&&x.e.read.disabled);x.click("append");assert(x.e.draft.value.includes("\nSynthetic transcript")&&x.e["candidate-panel"].hidden)});
 await test(async()=>{const x=setup();x.click("sample-one");const before=x.e.draft.value;x.click("capture");await x.settle();x.click("cancel-voice");await x.settle();assert(x.e.draft.value===before&&x.e["candidate-panel"].hidden&&!x.e.capture.disabled)});
 await test(async()=>{const x=setup();x.click("capture");await x.settle();x.click("stop");await x.settle();x.click("replace");assert(x.e.draft.value.startsWith("Synthetic transcript")&&!x.e.read.disabled)});
 await test(async()=>{const x=setup();x.click("sample-one");const before=x.e.draft.value;x.click("capture");await x.settle();x.click("stop");await x.settle();x.click("discard-transcript");assert(x.e.draft.value===before&&x.e["candidate-panel"].hidden)});
 await test(async()=>{const x=setup();x.click("sample-one");x.click("listen");await x.settle();assert(x.e.phase.textContent==="Reviewed"&&!x.e.approve.disabled&&x.e.save.disabled&&x.e.status.textContent.includes("not actual audio"))});
 await test(async()=>{const x=setup();x.click("sample-one");x.click("capture");await x.settle();x.doc.hidden=true;x.de.visibilitychange();await x.settle();assert(x.e.draft.value===""&&x.e.capture.disabled&&x.e.status.textContent.includes("closed"))});
 await test(async()=>{const x=setup();x.click("sample-one");x.we.pagehide();x.click("sample-two");assert(x.e.draft.value===""&&x.e["sample-two"].disabled)});
 await test(async()=>{const x=setup();x.click("sample-one");x.click("lock");assert(x.e.phase.textContent==="Session closed"&&x.e.lock.disabled&&x.saved()===0)});
 await test(async()=>{const x=setup(true);assert(x.e.phase.textContent==="Session closed"&&x.e.capture.disabled&&x.e["sample-one"].disabled&&x.e.draft.value==="");x.click("capture");await x.settle();assert(x.c.snapshot().phase==="closed"&&x.saved()===0)});
 return n;
}
test("13 mocked DOM synthetic preview cases",async()=>assert.equal(await runPreviewCases(mountSyntheticPreview,createPreviewVoice,createVoiceJournalController,start,transition),13));