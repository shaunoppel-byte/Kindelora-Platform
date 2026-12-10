import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPeriodInsights} from './reflect-period-insights.mjs';
function runPeriod(make){
 const assert=x=>{if(!x)throw Error("period fixture failed")};const rejects=f=>{let ok=false;try{f()}catch{ok=true}assert(ok)};let n=0;const test=f=>{f();n++};
 const e=(id,localDate)=>({id,localDate,phase:"approved",revision:1,approvedRevision:1,text:"synthetic private"});
 const base={unlocked:true,period:"week",anchor:"2026-12-10",entries:[e("a","2026-12-07"),e("b","2026-12-10"),e("c","2026-12-10")],selectedIds:["a","b","c"]};
 test(()=>{const r=make(base);assert(r.from==="2026-12-07"&&r.to==="2026-12-13"&&r.entryCount===3&&r.activeDays===2&&r.buckets[3].count===2&&r.buckets.length===7)});
 test(()=>{const r=make({...base,period:"month"});assert(r.from==="2026-12-01"&&r.to==="2026-12-31"&&r.calendarDays===31)});
 test(()=>{const r=make({...base,period:"quarter"});assert(r.from==="2026-10-01"&&r.to==="2026-12-31"&&r.buckets.length===3&&r.buckets[0].count===0)});
 test(()=>{const r=make({...base,period:"year"});assert(r.from==="2026-01-01"&&r.to==="2026-12-31"&&r.buckets.length===12&&r.calendarDays===365)});
 test(()=>{const r=make({...base,period:"month",anchor:"2024-02-29",entries:[e("a","2024-02-29")],selectedIds:["a"]});assert(r.calendarDays===29)});
 test(()=>{const r=make({...base,anchor:"2027-01-01",entries:[],selectedIds:[]});assert(r.from==="2026-12-28"&&r.to==="2027-01-03")});
 test(()=>{const r=make({...base,selectedIds:[]});assert(r.entryCount===0&&r.activeDays===0&&r.buckets.every(x=>x.count===0))});
 test(()=>{const r=make({...base,selectedIds:["b"]});assert(r.entryCount===1&&r.activeDays===1)});
 test(()=>rejects(()=>make({...base,selectedIds:["a","a"]})));
 test(()=>rejects(()=>make({...base,selectedIds:["missing"]})));
 test(()=>rejects(()=>make({...base,unlocked:false})));
 test(()=>rejects(()=>make({...base,entries:[e("a","2026-02-30")],selectedIds:["a"]})));
 test(()=>rejects(()=>make({...base,anchor:"2026-12-32"})));
 test(()=>rejects(()=>make({...base,entries:[e("a","2026-12-06")],selectedIds:["a"]})));
 test(()=>rejects(()=>make({...base,entries:[{...e("a","2026-12-07"),revision:2}],selectedIds:["a"]})));
 test(()=>rejects(()=>make({...base,entries:[{...e("a","2026-12-07"),phase:"draft"}],selectedIds:["a"]})));
 test(()=>rejects(()=>make({...base,entries:[...base.entries,base.entries[0]]})));
 test(()=>{const r=make(base);assert(!JSON.stringify(r).includes("synthetic private")&&Object.isFrozen(r.buckets)&&Object.isFrozen(r.buckets[0]))});
 return n;
}
test('18 period insight cases',()=>assert.equal(runPeriod(buildPeriodInsights),18));
