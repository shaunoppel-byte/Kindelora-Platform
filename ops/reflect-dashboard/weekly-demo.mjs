// Fictional metadata only. No real vault or export.
export function createWeeklyDemo({makeController,makeSession,buildPreview}={}){
 const fail=()=>{throw Error("sample report unavailable")};
 if(![makeController,makeSession,buildPreview].every(f=>typeof f==="function"))fail();
 const entries=Object.freeze([["sample-1","2026-12-07"],["sample-2","2026-12-09"],["sample-3","2026-12-09"],["sample-4","2026-12-12"]].map(([id,localDate])=>Object.freeze({id,localDate,phase:"approved",revision:1,approvedRevision:1})));
 let current=null,view=null,active=true,busy=false,generation=0;
 const clear=()=>{generation++;current?.lock();current=null;view=null};
 const close=()=>{active=false;clear()};
 const requireActive=()=>{if(!active||busy)fail()};
 const copy=()=>view?Object.freeze({...view}):null;
 const snapshot=()=>active?copy():null;
 async function run(fn){
  requireActive();busy=true;const g=generation;
  try{const result=await fn();if(!active||generation!==g)fail();view=result;return copy()}finally{busy=false}
 }
 const begin=ids=>{
  requireActive();if(!Array.isArray(ids)||ids.length===0||ids.length>entries.length||new Set(ids).size!==ids.length||ids.some(id=>!entries.some(e=>e.id===id)))fail();
  clear();
  const selectedIds=Object.freeze(ids.slice()),weekStart="2026-12-07";
  current=makeController({makeSession,buildPreview,weekStart,selectedIds,readSource:async()=>({unlocked:active,sessionId:"fictional-weekly-demo",weekStart,selectedIds,entries}),makeVoice:()=>fail()});
  return run(()=>current.begin());
 };
 const read=()=>run(()=>{if(!current||view?.phase!=="draft")fail();return current.read({revision:view.revision,confirmed:true})});
 const approve=()=>run(()=>{if(!current||view?.phase!=="reviewed")fail();return current.approve({revision:view.revision,confirmed:true})});
 const revise=()=>run(()=>{if(!current||!view||view.phase==="approved")fail();return current.edit({revision:view.revision,text:view.text+"\nA small moment of reflection is enough."})});
 const reset=()=>{requireActive();clear()};
 return Object.freeze({begin,read,approve,revise,reset,close,snapshot,entries});
}
