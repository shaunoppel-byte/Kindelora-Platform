import test from "node:test";
import assert from "node:assert/strict";
import {renderApprovedKeepsake} from "./reflect-keepsake-print.mjs";
function runPrintChecks(render){
 let n=0;const c=x=>{if(!x)throw Error("print check "+(n+1));n++};
 const doc={mode:"life-story",year:null,title:"A <story> & \"memory\"",note:"Fictional only",phase:"approved",chapters:[{title:"Chapter & care",entries:[{localDate:"2026-12-09",text:"Literal <script>alert(1)</script> & café — nothing executes."}]}]};
 const r=render({purpose:"local-print",document:doc});
 c(r.includes("A &lt;story&gt; &amp; &quot;memory&quot;"));c(r.includes("Chapter &amp; care"));c(r.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));c(!r.includes("<script>"));c(r.includes("@page{size:A4;margin:20mm}"));c(r.includes("Printed or saved copies are outside the journal vault."));c(r.includes('<p class="export-warning">'));c(r.includes('default-src \'none\''));c(r.includes("break-before:page"));c(r.includes("café — nothing executes."));
 let denied=false;try{render({purpose:"local-print",document:{...doc,phase:"draft"}})}catch{denied=true}c(denied);denied=false;try{render({purpose:"portable-json",document:doc})}catch{denied=true}c(denied);
 return n;
}
test("12 synthetic PDF renderer guards",()=>assert.equal(runPrintChecks(renderApprovedKeepsake),12));
