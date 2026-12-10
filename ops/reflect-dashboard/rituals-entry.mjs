import {createRitualDemo} from "./rituals-demo.mjs";
import {createSignatureExperiences} from "../reflect-signature-experiences.mjs";
import {start,transition} from "../reflect-review-prototype.mjs";
const demo=createRitualDemo({makeSignatures:createSignatureExperiences,start,transition}),$=id=>document.getElementById(id);
let closed=false,listed=false;
function clearLetters(){$("letter-list").replaceChildren();$("letter-detail").textContent="";$("letter-detail").hidden=true;$("close-letter").disabled=true;listed=false}
function render(){const v=demo.snapshot();$("options").disabled=closed;$("begin").disabled=closed;$("date-label").hidden=$("kind").value!=="future-self";$("revisit").disabled=closed||$("kind").value!=="future-self";
 $("draft-panel").hidden=!v;$("draft-title").textContent=v?.title||"Your own quiet moment.";$("revisit-text").textContent=v?.revisitOn?"Fictional revisit date: "+v.revisitOn+" · No reminder or timed lock.":"";
 $("optional-prompt").hidden=!v?.prompt;$("optional-prompt").textContent=v?.prompt||"";$("phase").textContent=v?({draft:"Draft · review required",reviewed:"Reviewed · approval required",approved:"Approved sample","handed-off":"Fictional reflection complete"}[v.phase]||""):"";
 $("draft-text").textContent=v?.text||"";for(const id of ["sample-one","sample-two"])$(id).disabled=closed||!v||v.finished;$("review").disabled=closed||v?.phase!=="draft"||!v?.text;$("approve").disabled=closed||v?.phase!=="reviewed";$("finish").disabled=closed||v?.phase!=="approved";$("finished-note").hidden=!v?.finished;
 $("due-only").disabled=closed;$("list").disabled=closed;$("reset").disabled=closed||(!v&&!listed)}
function doAction(fn){if(closed)return;try{fn();$("status").textContent="Fictional sample updated."}catch{$("status").textContent="Sample unavailable. Clear and try again."}render()}
function action(type,sample){const v=demo.snapshot();if(v)doAction(()=>demo.act({type,revision:v.revision,sample,confirmed:true}))}
function reset(){if(closed)return;demo.reset();clearLetters();render();$("status").textContent="Sample cleared."}
$("kind").onchange=reset;$("revisit").onchange=reset;$("prompt-option").onchange=reset;
$("begin").onclick=()=>doAction(()=>{clearLetters();demo.begin({kind:$("kind").value,revisitOn:$("kind").value==="future-self"?$("revisit").value:null,showPrompt:$("prompt-option").checked,confirmed:true})});
$("sample-one").onclick=()=>action("sample",0);$("sample-two").onclick=()=>action("sample",1);$("review").onclick=()=>action("read");$("approve").onclick=()=>action("approve");$("finish").onclick=()=>action("finish");$("reset").onclick=reset;
$("due-only").onchange=reset;
$("close-letter").onclick=()=>{$("letter-detail").textContent="";$("letter-detail").hidden=true;$("close-letter").disabled=true};
$("list").onclick=()=>doAction(()=>{clearLetters();const v=demo.list({dueOnly:$("due-only").checked,confirmed:true});listed=true;for(const e of v.items){const card=document.createElement("article"),body=document.createElement("div"),title=document.createElement("strong"),sub=document.createElement("span"),button=document.createElement("button");card.className="memory-card";title.textContent="Fictional letter · "+e.localDate;sub.textContent="Revisit "+e.revisitOn+(e.due?" · Due":" · Upcoming");body.append(title,sub);button.textContent="Open sample letter";button.setAttribute("aria-label","Open sample letter from "+e.localDate);button.onclick=()=>doAction(()=>{const letter=demo.openLetter({id:e.id,revision:e.revision,confirmed:true});$("letter-detail").textContent=letter.text;$("letter-detail").hidden=false;$("close-letter").disabled=false});card.append(body,button);$("letter-list").append(card)}if(v.total===0)$("letter-list").textContent="No matching fictional letters."});
function close(){if(closed)return;closed=true;demo.close();clearLetters();render();$("status").textContent="Sample cleared. Reload to start again."}
window.addEventListener("pagehide",close);document.addEventListener("visibilitychange",()=>{if(document.hidden)close()});
if(document.hidden)close();else{if(location.hash==="#rituals")$("kind").value="morning";render();$("status").textContent="Choose a fictional reflection."}
