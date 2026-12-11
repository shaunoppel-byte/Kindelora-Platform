import {createKeepsakeDemo} from "./keepsakes-demo.mjs";
import {createKeepsakeController} from "../reflect-keepsake-controller.mjs";
import {renderApprovedKeepsake} from "../reflect-keepsake-print.mjs";
import {createSampleExportLink} from "./keepsake-export-link.mjs";
const demo=createKeepsakeDemo({makeController:createKeepsakeController,renderPrint:p=>renderApprovedKeepsake(p,{fictionalSample:true})});
const $=id=>document.getElementById(id);let busy=false,closed=false;
const exportLink=createSampleExportLink({makeBlob:s=>new Blob([s],{type:"text/html;charset=utf-8"}),createURL:b=>URL.createObjectURL(b),revokeURL:u=>URL.revokeObjectURL(u)});
function renderExport(p){const a=$("download-book");a.hidden=true;a.removeAttribute("href");$("export-status").textContent="";if(!p||closed){exportLink.clear();return}try{const e=exportLink.prepare(p);a.href=e.url;a.download=e.filename;a.hidden=false}catch{exportLink.clear();$("export-status").textContent="Printable download unavailable. Clear the sample and try again."}}
const selected=()=>Array.from($("sample-list").querySelectorAll("input:checked"),x=>x).filter(x=>!x.disabled).map(x=>x.value);
function element(tag,cls,text){const e=document.createElement(tag);e.className=cls;if(text!==undefined)e.textContent=text;return e}
function drawBook(target,v){target.replaceChildren();if(!v)return;const cover=element("section","book-cover");cover.append(element("p","book-kicker","KINDELORA · REFLECT"),element("p","book-kicker",v.mode==="year-in-reflection"?"MY YEAR IN REFLECTION · 2026":"MY LIFE STORY"),element("h3","book-title",v.title),element("p","book-words",v.note),element("p","book-disclosure","FICTIONAL ENGINEERING SAMPLE · NOT A MEMBER RECORD"));target.append(cover);
 v.chapters.forEach((c,i)=>{const chapter=element("section","book-chapter");chapter.append(element("p","book-kicker","CHAPTER "+(i+1)),element("h4","",c.title));for(const e of c.entries){const article=element("article","book-entry");article.append(element("p","book-date",e.localDate),element("p","book-words",e.text));chapter.append(article)}target.append(chapter)})}
function render(){const v=demo.snapshot(),p=demo.prepared();$("selection").disabled=busy||closed||!!v||!!p;$("build").disabled=busy||closed||!!v||!!p||selected().length===0;$("review-panel").hidden=!v;$("print-panel").hidden=!p;
 $("phase").textContent=v?({draft:"Draft · review required",reviewed:"Reviewed · approval required",approved:"Approved sample"}[v.phase]||""):"";
 $("revise").disabled=busy||closed||!v;$("review").disabled=busy||closed||v?.phase!=="draft";$("approve").disabled=busy||closed||v?.phase!=="reviewed";$("privacy").disabled=busy||closed||v?.phase!=="approved";if(v?.phase!=="approved")$("privacy").checked=false;
 $("prepare").disabled=busy||closed||v?.phase!=="approved"||!$("privacy").checked;$("reset").disabled=busy||closed||(!v&&!p);
 drawBook($("draft-book"),v);renderExport(p)}
function populate(){const mode=$("mode").value;$("sample-list").replaceChildren();for(const e of demo.samples){const label=element("label","sample-choice"),input=element("input","");input.type="checkbox";input.value=e.id;input.disabled=mode==="year-in-reflection"&&!e.localDate.startsWith("2026-");input.checked=!input.disabled;label.append(input,document.createTextNode(e.localDate+" · "+e.chapter+(input.disabled?" · Outside 2026":"")));$("sample-list").append(label)}render()}
async function run(fn){if(busy||closed)return;busy=true;render();try{await fn();if(!closed)$("status").textContent="Sample updated."}catch{if(!closed)$("status").textContent="Sample unavailable. Clear and try again."}finally{busy=false;render()}}
$("build").onclick=()=>run(()=>demo.begin({mode:$("mode").value,selectedIds:selected()}));$("revise").onclick=()=>run(()=>demo.revise());$("review").onclick=()=>run(()=>demo.review());$("approve").onclick=()=>run(()=>demo.approve());$("prepare").onclick=()=>run(()=>demo.prepare({confirmed:true,privacyAcknowledged:$("privacy").checked}));$("reset").onclick=()=>run(()=>demo.reset());$("mode").onchange=populate;$("sample-list").onchange=render;$("privacy").onchange=render;
function close(){if(closed)return;closed=true;demo.close();exportLink.close();render();$("status").textContent="Sample cleared. Reload to start again."}
window.addEventListener("pagehide",close);document.addEventListener("visibilitychange",()=>{if(document.hidden)close()});
if(document.hidden)close();else{populate();$("status").textContent="Choose fictional sample memories."}
