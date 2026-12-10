// Fictional-only keepsake lifecycle; no real user input.
export function createKeepsakeDemo({makeController,renderPrint}={}){
 const fail=()=>{throw Error("fictional keepsake unavailable")};
 if(typeof makeController!=="function"||typeof renderPrint!=="function")fail();
 const rows=[["s1","2026-01-08","Small beginnings","I took a small step towards something new."],["s2","2026-06-14","Small beginnings","I made time to enjoy a quiet morning."],["s3","2026-12-09","Moments that mattered","I noticed a little victory worth remembering."],["s4","2025-12-10","Moments that mattered","A fictional memory of a summer garden."]];
 const entries=Object.freeze(rows.map(([id,localDate,chapter,text])=>Object.freeze({id,localDate,chapter,text,phase:"approved",revision:1,approvedRevision:1})));
 const samples=Object.freeze(entries.map(({id,localDate,chapter})=>Object.freeze({id,localDate,chapter})));
 let current=null,view=null,prepared=null,active=true,busy=false,generation=0;
 const clear=()=>{generation++;current?.lock();current=null;view=null;prepared=null};
 const close=()=>{active=false;clear()};
 const requireOpen=()=>{if(!active||busy)fail()};
 async function run(fn){
  requireOpen();busy=true;const g=generation;
  try{const result=await fn();if(!active||generation!==g)fail();return result}finally{busy=false}
 }
 function begin({mode="life-story",selectedIds}={}){
  requireOpen();if(!["life-story","year-in-reflection"].includes(mode)||!Array.isArray(selectedIds)||!selectedIds.length||selectedIds.length>4||new Set(selectedIds).size!==selectedIds.length||selectedIds.some(id=>!entries.some(e=>e.id===id&&(mode==="life-story"||e.localDate.startsWith("2026-")))))fail();
  const ids=new Set(selectedIds);
  const chapters=["Small beginnings","Moments that mattered"].map(title=>({title,selectedIds:entries.filter(e=>ids.has(e.id)&&e.chapter===title).map(e=>e.id)})).filter(c=>c.selectedIds.length);
  clear();
  current=makeController({mode,year:mode==="year-in-reflection"?2026:null,title:mode==="year-in-reflection"?"My Year in Reflection":"A Lifetime of Me",chapters,readSource:async({selectedIds})=>({unlocked:active,sessionId:"fictional-keepsake",entries:entries.filter(e=>selectedIds.includes(e.id))})});
  return run(async()=>{const v=await current.begin();if(!active)fail();view=v;return v});
 }
 const update=fn=>run(async()=>{if(!current||!view||prepared)fail();const v=await fn();if(!active)fail();view=v;return v});
 const review=()=>update(()=>current.review({revision:view.revision,confirmed:true}));
 const approve=()=>update(()=>current.approve({revision:view.revision,confirmed:true}));
 const revise=()=>update(()=>current.edit({revision:view.revision,title:view.mode==="life-story"?"The Moments That Made Me":"2026 — A Year to Remember",note:"A fictional keepsake of small moments and meaningful beginnings.",chapterTitles:view.chapters.map(c=>c.title)}));
 const prepare=({confirmed,privacyAcknowledged}={})=>run(async()=>{
  if(!current||view?.phase!=="approved"||prepared||confirmed!==true||privacyAcknowledged!==true)fail();
  const payload=await current.prepare({revision:view.revision,confirmed:true,privacyAcknowledged:true,purpose:"local-print"});if(!active)fail();
  const markup=renderPrint(payload);if(typeof markup!=="string"||!markup.includes("REFLECT"))fail();
  prepared=Object.freeze({document:payload.document,markup});view=null;current=null;return prepared;
 });
 const reset=()=>{requireOpen();clear()};
 return Object.freeze({samples,begin,review,approve,revise,prepare,reset,close,snapshot:()=>active?view:null,prepared:()=>active?prepared:null});
}
