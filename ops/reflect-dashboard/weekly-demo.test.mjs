import test from "node:test";
import assert from "node:assert/strict";
import {createWeeklyDemo} from "./weekly-demo.mjs";
import {createWeeklyReportController} from "../reflect-weekly-report-controller.mjs";
import {createReportSession} from "../reflect-report-session.mjs";
import {buildWeeklyPreview} from "../reflect-weekly-preview.mjs";
function runCases(make,makeController,makeSession,buildPreview){
 return (async()=>{
 const assert=x=>{if(!x)throw Error("weekly demo assertion")};const rejects=async f=>{let ok=false;try{await f()}catch{ok=true}assert(ok)};let n=0;const test=async f=>{await f();n++};const newDemo=()=>make({makeController,makeSession,buildPreview});
 await test(async()=>{const d=newDemo();assert(d.snapshot()===null&&d.entries.length===4)});
 await test(async()=>{const d=newDemo();const v=await d.begin(["sample-1","sample-2","sample-3"]);assert(v.phase==="draft"&&v.preview.entryCount===3&&v.preview.activeDays===2)});
 await test(async()=>{const d=newDemo();await rejects(()=>d.begin([]));assert(d.snapshot()===null)});
 await test(async()=>{const d=newDemo();await rejects(()=>d.begin(["sample-1","sample-1"]))});
 await test(async()=>{const d=newDemo();await rejects(()=>d.begin(["real-person"]))});
 await test(async()=>{const d=newDemo();await d.begin(["sample-1"]);await rejects(()=>d.approve());assert(d.snapshot().phase==="draft")});
 await test(async()=>{const d=newDemo();await d.begin(["sample-1"]);assert((await d.read()).phase==="reviewed");assert((await d.approve()).phase==="approved")});
 await test(async()=>{const d=newDemo();await d.begin(["sample-2"]);await d.read();const v=await d.revise();assert(v.phase==="draft"&&v.revision===2);await rejects(()=>d.approve())});
 await test(async()=>{const d=newDemo();await d.begin(["sample-2"]);await d.read();await d.approve();await rejects(()=>d.revise())});
 await test(async()=>{const d=newDemo();await d.begin(["sample-1"]);await d.read();await d.approve();d.reset();assert(d.snapshot()===null);assert((await d.begin(["sample-4"])).phase==="draft")});
 await test(async()=>{const d=newDemo();const ids=["sample-1"];const p=d.begin(ids);ids[0]="sample-4";const v=await p;assert(v.preview.days[0].count===1&&v.preview.days[5].count===0)});
 await test(async()=>{const d=newDemo();const p=d.begin(["sample-1"]);await rejects(()=>d.begin(["sample-2"]));await p});
 await test(async()=>{const d=newDemo();const p=d.begin(["sample-1"]);d.close();await rejects(()=>p);assert(d.snapshot()===null);await rejects(()=>d.begin(["sample-1"]))});
 await test(async()=>{const d=newDemo();await d.begin(["sample-1"]);d.close();await rejects(()=>d.read());assert(d.snapshot()===null)});
 await test(async()=>{const d=newDemo();const v=await d.begin(["sample-1","sample-4"]);assert(!JSON.stringify(v).includes("sample-1")&&v.preview.days.length===7&&v.preview.activeDays===2)});
 return n;
 })();
}
test("15 synthetic weekly demo lifecycle cases",async()=>assert.equal(await runCases(createWeeklyDemo,createWeeklyReportController,createReportSession,buildWeeklyPreview),15));
