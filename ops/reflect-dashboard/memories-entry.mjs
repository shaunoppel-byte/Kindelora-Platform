import {createMemoriesDemo} from "./memories-demo.mjs";
import {discoverJournalMemories} from "../reflect-memory-discovery.mjs";
import {buildSyntheticHistory} from "../reflect-history-preview.mjs";
const demo=createMemoriesDemo({discover:discoverJournalMemories,buildHistory:buildSyntheticHistory});
const $=id=>document.getElementById(id);let closed=false;
function clearDetail(){$("detail").hidden=true;$("detail-date").textContent="";$("detail-text").textContent="";$("close-detail").disabled=true}
function clearResults(){clearDetail();$("results").hidden=true;$("timeline").replaceChildren();$("calendar").replaceChildren();$("count").textContent="";$("empty").hidden=true;$("clear").disabled=true}
function reset(){if(closed)return;demo.clear();clearResults();$("status").textContent="Sample memories cleared."}
function showMemory(item){if(closed)return;try{const e=demo.read({id:item.id,revision:item.revision,confirmed:true});$("detail-date").textContent=e.localDate;$("detail-text").textContent=e.text;$("detail").hidden=false;$("close-detail").disabled=false;$("status").textContent="Fictional memory opened."}catch{clearDetail();$("status").textContent="Sample unavailable."}}
function browse(){if(closed)return;reset();try{const v=demo.browse({mode:$("mode").value,collection:$("collection").value||null,tag:$("tag").value||null,query:$("query").value,favoritesOnly:$("favorites").checked});$("results").hidden=false;$("count").textContent=v.total+" matching sample memories";$("empty").hidden=v.total!==0;$("clear").disabled=false;
 for(const e of v.timeline){const card=document.createElement("article");card.className="memory-card";const body=document.createElement("div"),date=document.createElement("strong"),label=document.createElement("span"),button=document.createElement("button");date.textContent=e.localDate;label.textContent=e.collection+(e.favorite?" · Favourite":"");body.append(date,label);button.textContent="Open sample";button.setAttribute("aria-label","Open sample from "+e.localDate+" · "+e.collection);button.onclick=()=>showMemory(e);card.append(body,button);$("timeline").append(card)}
 for(const e of v.calendar){const cell=document.createElement("div");cell.className="week-day";cell.setAttribute("role","listitem");const date=document.createElement("span"),count=document.createElement("strong");date.textContent=e.localDate;count.textContent=String(e.count);cell.append(date,count);$("calendar").append(cell)}$("status").textContent="Fictional results ready."}catch{reset();$("status").textContent="Sample unavailable."}}
$("browse").onclick=browse;$("clear").onclick=reset;$("close-detail").onclick=clearDetail;$("filters").onchange=reset;
function close(){if(closed)return;closed=true;demo.close();clearResults();$("filters").disabled=true;$("browse").disabled=true;$("status").textContent="Sample cleared. Reload to start again."}
window.addEventListener("pagehide",close);document.addEventListener("visibilitychange",()=>{if(document.hidden)close()});
if(document.hidden)close();else{$("filters").disabled=false;$("browse").disabled=false;$("status").textContent="Choose fictional sample filters."}
