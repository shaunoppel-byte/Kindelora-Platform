import test from "node:test";
import assert from "node:assert/strict";
import {createMemoriesDemo} from "./memories-demo.mjs";
import {discoverJournalMemories} from "../reflect-memory-discovery.mjs";
import {buildSyntheticHistory} from "../reflect-history-preview.mjs";
async function runCases(make,discover,buildHistory){
 const assert=x=>{if(!x)throw Error("memories demo assertion")},reject=f=>{let ok=false;try{f()}catch{ok=true}assert(ok)};let n=0;const test=f=>{f();n++};const newDemo=()=>make({discover,buildHistory});
 test(()=>{const d=newDemo();assert(d.snapshot()===null);const v=d.browse();assert(v.total===6&&v.timeline[0].id==="m1"&&v.timeline[5].id==="m6")});
 test(()=>{const v=newDemo().browse();assert(v.calendar.length===5&&v.calendar.find(x=>x.localDate==="2026-12-09").count===2)});
 test(()=>{const v=newDemo().browse({mode:"on-this-day"});assert(v.total===2&&v.timeline.every(x=>x.localDate!=="2026-12-10"))});
 test(()=>{assert(newDemo().browse({favoritesOnly:true}).total===3)});
 test(()=>{assert(newDemo().browse({collection:"Gratitude"}).total===2)});
 test(()=>{assert(newDemo().browse({tag:"Nature"}).total===2)});
 test(()=>{assert(newDemo().browse({query:"quiet"}).total===1)});
 test(()=>{assert(newDemo().browse({query:"courage"}).total===2)});
 test(()=>{assert(newDemo().browse({mode:"on-this-day",favoritesOnly:true}).total===1)});
 test(()=>{const v=newDemo().browse({query:"friendship",favoritesOnly:true});assert(v.total===0&&v.calendar.length===0)});
 test(()=>{const d=newDemo();reject(()=>d.browse({query:"real personal note"}));assert(d.snapshot()===null)});
 test(()=>{const d=newDemo();reject(()=>d.browse({collection:"unknown"}));reject(()=>d.browse({mode:"unknown"}));reject(()=>d.browse({favoritesOnly:1}));reject(()=>d.browse({tag:"unknown"}))});
 test(()=>{const d=newDemo();reject(()=>d.read({id:"m1",revision:1,confirmed:true}));d.browse();reject(()=>d.read({id:"m1",revision:1,confirmed:false}));reject(()=>d.read({id:"m1",revision:2,confirmed:true}))});
 test(()=>{const d=newDemo();const v=d.browse();assert(!JSON.stringify(v).includes("A small step"));assert(d.read({id:"m1",revision:1,confirmed:true}).text.includes("small step"))});
 test(()=>{const d=newDemo();d.browse();d.browse({mode:"on-this-day"});reject(()=>d.read({id:"m1",revision:1,confirmed:true}))});
 test(()=>{const d=newDemo();d.browse();d.clear();assert(d.snapshot()===null);reject(()=>d.read({id:"m1",revision:1,confirmed:true}));assert(d.browse().total===6)});
 test(()=>{const d=newDemo();d.browse();d.close();assert(d.snapshot()===null);reject(()=>d.browse());reject(()=>d.clear());reject(()=>d.read({id:"m1",revision:1,confirmed:true}))});
 test(()=>{const v=newDemo().browse();assert(Object.isFrozen(v)&&Object.isFrozen(v.timeline)&&Object.isFrozen(v.timeline[0])&&Object.isFrozen(v.calendar))});
 return n;
}
test("18 fictional memory lifecycle cases",async()=>assert.equal(await runCases(createMemoriesDemo,discoverJournalMemories,buildSyntheticHistory),18));
