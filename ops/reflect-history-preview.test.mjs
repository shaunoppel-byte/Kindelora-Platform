import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSyntheticHistory} from './reflect-history-preview.mjs';
function runHistoryCases(build){
 const assert=x=>{if(!x)throw Error("history assertion failed")};const rejects=f=>{let ok=false;try{f()}catch{ok=true}assert(ok)};let n=0;const test=f=>{f();n++};
 const e=(id="a",localDate="2026-12-10")=>({id,localDate,phase:"approved",revision:1,approvedRevision:1,text:"synthetic text"});
 const input={unlocked:true,from:"2026-12-01",to:"2026-12-31"};
 test(()=>{const r=build({...input,entries:[e("b"),e("a"),e("c","2026-12-11")]});assert(r.timeline.map(x=>x.id).join(",")==="c,a,b");assert(r.calendar[0].count===2&&r.calendar[1].count===1)});
 test(()=>{const r=build({...input,entries:[e("a","2026-11-30"),e("b","2026-12-31")]});assert(r.timeline.length===1&&r.timeline[0].id==="b")});
 test(()=>{const r=build({...input,entries:[]});assert(r.timeline.length===0&&r.calendar.length===0)});
 test(()=>rejects(()=>build({...input,unlocked:false,entries:[e()]})));
 test(()=>rejects(()=>build({...input,entries:[e(),e()]})));
 test(()=>rejects(()=>build({...input,entries:[{...e(),phase:"draft"}]})));
 test(()=>rejects(()=>build({...input,entries:[{...e(),revision:2}]})));
 test(()=>rejects(()=>build({...input,entries:[e("a","2026-02-30")]})));
 test(()=>rejects(()=>build({...input,from:"2027-01-01",entries:[]})));
 test(()=>{const r=build({...input,entries:[e()]});assert(!JSON.stringify(r).includes("synthetic text")&&Object.isFrozen(r.timeline)&&Object.isFrozen(r.timeline[0])&&Object.isFrozen(r.calendar[0]))});
 return n;
}
test('10 history and calendar cases',()=>assert.equal(runHistoryCases(buildSyntheticHistory),10));
