import {test} from 'node:test';
import {createReportSession} from './reflect-report-session.mjs';
import {buildWeeklyPreview} from './reflect-weekly-preview.mjs';
function runReportCases(createReportSession,buildPreview){
  let count=0;const eq=(a,b)=>{if(a!==b)throw Error("mismatch")};const rejects=f=>{let ok=false;try{f()}catch{ok=true}if(!ok)throw Error("unexpected acceptance")};const test=(n,f)=>{f();count++};
  function setup(){
    let s={unlocked:true,sessionId:"synthetic-vault",weekStart:"2026-12-07",entries:[{id:"synthetic-a",revision:1,approvedRevision:1,phase:"approved",localDate:"2026-12-08",text:"hidden source text"}],selectedIds:["synthetic-a"]};
    const session=createReportSession({readSource:()=>s,buildPreview});const d=session.begin();
    const act=(type,extra={})=>session.act({type,revision:d.revision,...extra});
    const approve=()=>{act("review",{method:"read",completed:true});return act("approve",{confirmed:true})};
    return {s,session,d,act,approve};
  }
  test("draft is private aggregate only",()=>{const x=setup();eq(x.d.phase,"draft");if(x.d.text.includes("hidden source")||x.d.text.includes("synthetic-a"))throw Error("leak");});
  test("no approval without review",()=>{const x=setup();rejects(()=>x.act("approve",{confirmed:true}));});
  test("incomplete listening denied",()=>{const x=setup();rejects(()=>x.act("review",{method:"listen",completed:false}));});
  test("review does not imply approval",()=>{const x=setup();x.act("review",{method:"read",completed:true});rejects(()=>x.act("prepare",{purpose:"local-pdf",confirmed:true,privacyAcknowledged:true}));});
  test("approval requires confirmation",()=>{const x=setup();x.act("review",{method:"read",completed:true});rejects(()=>x.act("approve",{confirmed:false}));});
  test("approved PDF payload exact text",()=>{const x=setup(),a=x.approve();eq(x.act("prepare",{purpose:"local-pdf",confirmed:true,privacyAcknowledged:true}).text,a.text);});
  test("PDF privacy warning required",()=>{const x=setup();x.approve();rejects(()=>x.act("prepare",{purpose:"local-pdf",confirmed:true}));});
  test("local playback confirmation required",()=>{const x=setup();x.approve();rejects(()=>x.act("prepare",{purpose:"local-playback",confirmed:true}));});
  test("approved local playback",()=>{const x=setup();x.approve();eq(x.act("prepare",{purpose:"local-playback",confirmed:true,localOnly:true}).purpose,"local-playback");});
  test("email and network export denied",()=>{const x=setup();x.approve();rejects(()=>x.act("prepare",{purpose:"email",confirmed:true}));});
  test("archive is explicit handoff only",()=>{const x=setup();const a=x.approve();eq(x.act("prepare",{purpose:"encrypted-archive",confirmed:true}).text,a.text);});
  test("single handoff",()=>{const x=setup();x.approve();x.act("prepare",{purpose:"encrypted-archive",confirmed:true});rejects(()=>x.act("prepare",{purpose:"encrypted-archive",confirmed:true}));});
  test("edit invalidates approval",()=>{const x=setup();x.approve();const d=x.act("edit",{text:"My own synthetic words"});eq(d.phase,"draft");rejects(()=>x.session.act({type:"prepare",revision:d.revision,purpose:"local-pdf",confirmed:true,privacyAcknowledged:true}));});
  test("old revision rejected after edit",()=>{const x=setup();x.act("edit",{text:"Updated"});rejects(()=>x.act("review",{method:"read",completed:true}));});
  test("edited text approved exactly",()=>{const x=setup();const d=x.act("edit",{text:"Edited synthetic summary"});x.session.act({type:"review",revision:d.revision,method:"listen",completed:true});x.session.act({type:"approve",revision:d.revision,confirmed:true});eq(x.session.act({type:"prepare",revision:d.revision,purpose:"local-playback",confirmed:true,localOnly:true}).text,d.text);});
  test("source revision invalidates even if counts match",()=>{const x=setup();x.approve();x.s.entries[0].revision=2;x.s.entries[0].approvedRevision=2;rejects(()=>x.act("prepare",{purpose:"encrypted-archive",confirmed:true}));});
  test("selection change invalidates",()=>{const x=setup();x.approve();x.s.selectedIds=[];rejects(()=>x.act("prepare",{purpose:"encrypted-archive",confirmed:true}));});
  test("vault account session change invalidates",()=>{const x=setup();x.approve();x.s.sessionId="another-session";rejects(()=>x.act("prepare",{purpose:"encrypted-archive",confirmed:true}));});
  test("vault locking invalidates",()=>{const x=setup();x.approve();x.s.unlocked=false;rejects(()=>x.act("prepare",{purpose:"encrypted-archive",confirmed:true}));x.s.unlocked=true;rejects(()=>x.act("prepare",{purpose:"encrypted-archive",confirmed:true}));});
  test("explicit discard closes session",()=>{const x=setup();eq(x.act("discard").phase,"closed");rejects(()=>x.session.begin());});
  test("unknown purpose denied",()=>{const x=setup();x.approve();rejects(()=>x.act("prepare",{purpose:"remote-speech",confirmed:true}));});
  test("blank and oversized edits denied",()=>{const x=setup();rejects(()=>x.act("edit",{text:"  "}));rejects(()=>x.act("edit",{text:"x".repeat(20001)}));});
  test("source text not automatically carried into payload",()=>{const x=setup();x.approve();const p=x.act("prepare",{purpose:"encrypted-archive",confirmed:true});if(JSON.stringify(p).includes("hidden source text")||JSON.stringify(p).includes("synthetic-a"))throw Error("leak");});
  return count;
}
test('23 report consent and source binding cases',()=>{if(runReportCases(createReportSession,buildWeeklyPreview)!==23)throw Error('fixture count mismatch')});
