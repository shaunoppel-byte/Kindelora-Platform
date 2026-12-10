import {test} from 'node:test';
import {start,transition} from './reflect-review-prototype.mjs';
function runCases(start,transition){
  const cases=[];const eq=(a,b)=>{if(a!==b)throw Error("unexpected result")};const rejects=(f)=>{let ok=false;try{f()}catch{ok=true}if(!ok)throw Error("unexpected acceptance")};const test=(name,f)=>{f();cases.push(name)};
  const d=()=>transition(start(),{type:"edit",text:"Synthetic reflection"});
  const reviewed=(method="read")=>transition(d(),{type:"review",revision:1,method,completed:true});
  const approved=(method="read")=>transition(reviewed(method),{type:"approve",revision:1,confirmed:true});
  test("read approval handoff",()=>eq(transition(approved(),{type:"handoff",revision:1}).phase,"handed-off"));
  test("listen approval handoff",()=>eq(transition(approved("listen"),{type:"handoff",revision:1}).phase,"handed-off"));
  test("unreviewed cannot approve",()=>rejects(()=>transition(d(),{type:"approve",revision:1,confirmed:true})));
  test("unapproved cannot handoff",()=>rejects(()=>transition(reviewed(),{type:"handoff",revision:1})));
  test("partial playback denied",()=>rejects(()=>transition(d(),{type:"review",revision:1,method:"listen",completed:false})));
  test("explicit confirmation required",()=>rejects(()=>transition(reviewed(),{type:"approve",revision:1,confirmed:false})));
  test("edit invalidates approval",()=>{const s=transition(approved(),{type:"edit",text:"Corrected synthetic text"});eq(s.approval,null);eq(s.review,null);rejects(()=>transition(s,{type:"handoff",revision:2}));});
  test("stale review denied",()=>rejects(()=>transition(d(),{type:"review",revision:0,method:"read",completed:true})));
  test("stale handoff denied",()=>rejects(()=>transition(approved(),{type:"handoff",revision:0})));
  test("empty text denied",()=>rejects(()=>transition(start(),{type:"review",revision:0,method:"read",completed:true})));
  test("discard clears text and locks state",()=>{const s=transition(approved(),{type:"discard"});eq(s.text,"");eq(s.approval,null);rejects(()=>transition(s,{type:"edit",text:"new"}));});
  test("duplicate handoff denied",()=>rejects(()=>transition(transition(approved(),{type:"handoff",revision:1}),{type:"handoff",revision:1})));
  test("unknown review method denied",()=>rejects(()=>transition(d(),{type:"review",revision:1,method:"original-audio",completed:true})));
  test("bounded prototype draft",()=>rejects(()=>transition(start(),{type:"edit",text:"x".repeat(20001)})));
  return cases;
}
test('all 14 synthetic review contract cases',()=>{if(runCases(start,transition).length!==14)throw Error('fixture count mismatch')});
