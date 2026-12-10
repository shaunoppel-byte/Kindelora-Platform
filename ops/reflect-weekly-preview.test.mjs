import {test} from 'node:test';
import {buildWeeklyPreview} from './reflect-weekly-preview.mjs';
function runWeeklyCases(buildWeeklyPreview){
  const names=[];const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error("fixture mismatch")};const rejects=f=>{let rejected=false;try{f()}catch{rejected=true}if(!rejected)throw Error("unexpected acceptance")};const test=(n,f)=>{f();names.push(n)};
  const e=(id,localDate,extra={})=>({id,localDate,phase:"approved",revision:1,approvedRevision:1,...extra});
  const base={weekStart:"2026-12-07",entries:[e("a","2026-12-07"),e("b","2026-12-07"),e("c","2026-12-13"),e("d","2026-12-09",{phase:"draft"})],selectedIds:["a","b","c"]};
  const preview=extra=>buildWeeklyPreview({...base,...extra});
  test("counts and boundaries",()=>{const p=preview({});eq([p.entryCount,p.activeDays,p.weekEnd],[3,2,"2026-12-13"]);eq(p.days.map(x=>x.count),[2,0,0,0,0,0,1])});
  test("explicit empty selection",()=>eq(preview({selectedIds:[]}).entryCount,0));
  test("omitted selection denied",()=>rejects(()=>preview({selectedIds:undefined})));
  test("duplicate selected ID denied",()=>rejects(()=>preview({selectedIds:["a","a"]})));
  test("duplicate source ID denied",()=>rejects(()=>preview({entries:[...base.entries,base.entries[0]]})));
  test("unknown ID denied",()=>rejects(()=>preview({selectedIds:["unknown"]})));
  test("unapproved source denied",()=>rejects(()=>preview({selectedIds:["d"]})));
  test("stale approval denied",()=>rejects(()=>preview({entries:[e("a","2026-12-07",{revision:2})],selectedIds:["a"]})));
  test("invalid revision denied",()=>rejects(()=>preview({entries:[e("a","2026-12-07",{revision:0,approvedRevision:0})],selectedIds:["a"]})));
  test("out of week denied",()=>rejects(()=>preview({weekStart:"2026-12-08",selectedIds:["a"]})));
  test("invalid date denied",()=>rejects(()=>preview({weekStart:"2026-02-30",selectedIds:[]})));
  test("leap day and month rollover",()=>eq(buildWeeklyPreview({weekStart:"2028-02-27",entries:[e("x","2028-02-29")],selectedIds:["x"]}).weekEnd,"2028-03-04"));
  test("year rollover",()=>eq(buildWeeklyPreview({weekStart:"2026-12-29",entries:[],selectedIds:[]}).weekEnd,"2027-01-04"));
  test("text and identifiers not emitted",()=>{const p=preview({entries:[e("private-id","2026-12-07",{text:"synthetic-private-text",audio:"synthetic-audio"})],selectedIds:["private-id"]});const s=JSON.stringify(p);if(s.includes("private-id")||s.includes("synthetic-private-text")||s.includes("synthetic-audio"))throw Error("unexpected sensitive output")});
  test("immutable result",()=>{const p=preview({});if(!Object.isFrozen(p)||!Object.isFrozen(p.days)||!p.days.every(Object.isFrozen))throw Error("mutable preview")});
  test("ordering deterministic",()=>eq(preview({selectedIds:["c","b","a"]}),preview({})));
  test("invalid ID denied",()=>rejects(()=>preview({selectedIds:["__ invalid"]})));
  test("source array unchanged",()=>{const before=JSON.stringify(base);preview({});eq(JSON.stringify(base),before)});
  return names;
}
test('18 synthetic weekly preview cases',()=>{if(runWeeklyCases(buildWeeklyPreview).length!==18)throw Error('fixture count mismatch')});
