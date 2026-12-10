import {createWeeklyDemo} from "./weekly-demo.mjs";
import {createWeeklyReportController} from "../reflect-weekly-report-controller.mjs";
import {createReportSession} from "../reflect-report-session.mjs";
import {buildWeeklyPreview} from "../reflect-weekly-preview.mjs";
const demo=createWeeklyDemo({makeController:createWeeklyReportController,makeSession:createReportSession,buildPreview:buildWeeklyPreview});
const $=id=>document.getElementById(id);
const ids=["build","review","revise","approve","reset"],buttons=ids.map($);
let busy=false,closed=false;
const selected=()=>Array.from($("sample-selection").querySelectorAll("input:checked"),x=>x.value);
function render(){
 const v=demo.snapshot();$("report").hidden=!v;$("sample-selection").disabled=busy||closed||!!v;
 $("build").disabled=busy||closed||!!v||selected().length===0;
 $("review").disabled=busy||closed||v?.phase!=="draft";
 $("revise").disabled=busy||closed||v?.phase!=="reviewed";
 $("approve").disabled=busy||closed||v?.phase!=="reviewed";
 $("reset").disabled=busy||closed||!v;
 $("phase").textContent=v?({draft:"Draft · review required",reviewed:"Reviewed · approval required",approved:"Approved sample"}[v.phase]||""):"";
 $("entry-count").textContent=v?String(v.preview.entryCount):"0";$("day-count").textContent=v?String(v.preview.activeDays):"0";
 $("week-days").replaceChildren();if(v)for(const d of v.preview.days){const cell=document.createElement("div");cell.className="week-day";cell.setAttribute("role","listitem");const label=document.createElement("span");label.textContent=d.date.slice(5);const count=document.createElement("strong");count.textContent=String(d.count);cell.append(label,count);$("week-days").append(cell)}
 $("report-text").textContent=v?.text||"";$("approval-note").hidden=v?.phase!=="approved";
}
async function run(fn){if(busy||closed)return;busy=true;render();try{await fn();if(!closed)$("status").textContent="Sample updated."}catch{if(!closed)$("status").textContent="Sample unavailable. Clear and try again."}finally{busy=false;render()}}
$("build").onclick=()=>run(()=>demo.begin(selected()));$("review").onclick=()=>run(()=>demo.read());$("revise").onclick=()=>run(()=>demo.revise());$("approve").onclick=()=>run(()=>demo.approve());$("reset").onclick=()=>run(()=>demo.reset());$("sample-selection").onchange=render;
function close(){if(closed)return;closed=true;demo.close();render();buttons.forEach(b=>b.disabled=true);$("status").textContent="Sample cleared. Reload to start again."}
window.addEventListener("pagehide",close);document.addEventListener("visibilitychange",()=>{if(document.hidden)close()});
$("status").textContent="Choose fictional sample entries.";if(document.hidden)close();else render();
