import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverJournalMemories} from './reflect-memory-discovery.mjs';
function runMemories(make){
 const assert=x=>{if(!x)throw Error("memory fixture failed")};const rejects=f=>{let ok=false;try{f()}catch{ok=true}assert(ok)};let n=0;const test=f=>{f();n++};
 const e=(id,localDate,extra={})=>({id,localDate,phase:"approved",revision:1,approvedRevision:1,text:"Synthetic quiet morning",favorite:false,collection:"Life",tags:["Gratitude"],...extra});
 const base={unlocked:true,anchor:"2026-12-10",entries:[e("a","2025-12-10",{favorite:true}),e("b","2024-12-10",{collection:"Family"}),e("c","2026-12-10"),e("d","2026-12-11"),e("e","2025-12-09",{text:"Synthetic café",tags:["Travel"]})],selectedIds:["a","b","c","d","e"]};
 test(()=>{const r=make(base);assert(r.total===4&&r.items.map(x=>x.id).join(",")==="c,a,e,b")});
 test(()=>{const r=make({...base,mode:"on-this-day"});assert(r.items.map(x=>x.id).join(",")==="a,b")});
 test(()=>{const r=make({...base,favoritesOnly:true});assert(r.total===1&&r.items[0].id==="a")});
 test(()=>{const r=make({...base,collection:"family"});assert(r.total===1&&r.items[0].id==="b")});
 test(()=>{const r=make({...base,tag:"TRAVEL"});assert(r.total===1&&r.items[0].id==="e")});
 test(()=>{const r=make({...base,query:"CAFE\u0301"});assert(r.total===1&&r.items[0].id==="e")});
 test(()=>{const r=make({...base,limit:1});assert(r.total===4&&r.items.length===1)});
 test(()=>{const r=make({...base,selectedIds:["b"],mode:"on-this-day"});assert(r.total===1&&r.items[0].id==="b")});
 test(()=>{const r=make({...base,selectedIds:[]});assert(r.total===0)});
 test(()=>rejects(()=>make({...base,unlocked:false})));
 test(()=>rejects(()=>make({...base,selectedIds:["a","a"]})));
 test(()=>rejects(()=>make({...base,selectedIds:["missing"]})));
 test(()=>rejects(()=>make({...base,entries:[...base.entries,{...base.entries[0]}]})));
 test(()=>rejects(()=>make({...base,entries:[{...base.entries[0],phase:"draft"}],selectedIds:["a"]})));
 test(()=>rejects(()=>make({...base,entries:[{...base.entries[0],revision:2}],selectedIds:["a"]})));
 test(()=>rejects(()=>make({...base,query:"x".repeat(201)})));
 test(()=>{const r=make({...base,anchor:"2024-02-29",entries:[e("a","2020-02-29")],selectedIds:["a"],mode:"on-this-day"});assert(r.total===1)});
 test(()=>{const r=make(base);assert(!JSON.stringify(r).includes("Synthetic")&&!JSON.stringify(r).includes("Gratitude")&&Object.isFrozen(r.items)&&Object.isFrozen(r.items[0]))});
 return n;
}
test('18 memory discovery cases',()=>assert.equal(runMemories(discoverJournalMemories),18));
