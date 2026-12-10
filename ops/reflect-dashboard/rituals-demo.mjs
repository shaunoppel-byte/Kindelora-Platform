// Fictional-only, optional reflection lifecycle; no real user input.
export function createRitualDemo({makeSignatures,start,transition}={}){
 const fail=()=>{throw Error("fictional reflection unavailable")};
 if(![makeSignatures,start,transition].every(f=>typeof f==="function"))fail();
 const signatures=makeSignatures(),anchor="2026-12-10";
 const templates=Object.freeze({
  "future-self":Object.freeze({title:"A Letter to My Future Self",samples:Object.freeze(["I hope you remember the little steps that brought you here.","I hope you still make room for quiet moments and kindness."])}),
  morning:Object.freeze({title:"A Gentle Beginning",samples:Object.freeze(["Today I will make room for one small, meaningful step.","Today I will give myself permission to begin again."])}),
  evening:Object.freeze({title:"A Quiet Ending",samples:Object.freeze(["I can appreciate one small thing about today.","I can leave unfinished things for another day."])})
 });
 const dates=Object.freeze(["2027-01-10","2027-06-10","2027-12-10"]);
 const oldLetters=Object.freeze([Object.freeze({id:"letter-1",localDate:"2025-12-10",phase:"approved",revision:1,approvedRevision:1,signature:signatures.validate({kind:"future-self",revisitOn:anchor},"2025-12-10"),text:"A fictional letter about noticing small joys."}),Object.freeze({id:"letter-2",localDate:"2026-11-10",phase:"approved",revision:1,approvedRevision:1,signature:signatures.validate({kind:"future-self",revisitOn:"2027-01-10"},"2026-11-10"),text:"A fictional letter about looking forward with curiosity."})]);
 let active=true,state=null,mode=null,choice=null,prompt=null,revisionClock=0,finished=false,allowed=new Set();
 const requireOpen=()=>{if(!active)fail()};
 const snapshot=()=>active&&state?Object.freeze({mode,title:templates[mode].title,phase:state.phase,revision:state.revision,text:state.text,prompt,revisitOn:choice.signature.revisitOn,finished}):null;
 function begin({kind,revisitOn=null,showPrompt=false,confirmed}={}){
  requireOpen();if(!Object.hasOwn(templates,kind)||typeof showPrompt!=="boolean"||confirmed!==true||(kind==="future-self"?!dates.includes(revisitOn):revisitOn!==null))fail();
  const next=signatures.choose({kind:kind==="future-self"?"future-self":kind==="morning"?"intention":"gratitude",localDate:anchor,revisitOn,confirmed:true,showPrompt:false});
  // Prompts are optional; ritual-specific wording is not an AI recommendation.
  const optional=showPrompt?(kind==="future-self"?"What would you like your future self to remember?":kind==="morning"?"What small intention would feel kind to yourself today?":"What is one moment you would like to appreciate?"):null;
  state=Object.freeze({...start(),revision:++revisionClock});mode=kind;choice=next;prompt=optional;finished=false;allowed.clear();return snapshot();
 }
 function act({type,revision,sample,confirmed}={}){
  requireOpen();if(!state||finished||revision!==state.revision)fail();
  if(type==="sample"){if(!Number.isInteger(sample)||sample<0||sample>1)fail();state=transition(state,{type:"edit",text:templates[mode].samples[sample]});revisionClock=state.revision}
  else if(type==="read"){if(state.phase!=="draft"||confirmed!==true)fail();state=transition(state,{type:"review",method:"read",completed:true,revision})}
  else if(type==="approve"){state=transition(state,{type:"approve",revision,confirmed})}
  else if(type==="finish"){if(confirmed!==true)fail();state=transition(state,{type:"handoff",revision});finished=true}
  else fail();
  return snapshot();
 }
 function list({dueOnly=false,confirmed}={}){
  requireOpen();const result=signatures.discover({unlocked:true,entries:oldLetters,selectedIds:oldLetters.map(x=>x.id),anchor,kind:"future-self",dueOnly,confirmed});
  allowed=new Set(result.items.map(x=>x.id));return Object.freeze({items:Object.freeze(result.items.map(e=>Object.freeze({...e,due:e.revisitOn<=anchor}))),total:result.total});
 }
 function openLetter({id,revision,confirmed}={}){
  requireOpen();if(confirmed!==true||!allowed.has(id))fail();const e=oldLetters.find(x=>x.id===id);if(!e||revision!==e.revision)fail();
  // Revisit dates are discovery metadata, not timed encryption or access restrictions.
  return Object.freeze({text:e.text,localDate:e.localDate,revisitOn:e.signature.revisitOn});
 }
 function reset(){requireOpen();state=null;mode=null;choice=null;prompt=null;finished=false;allowed.clear()}
 function close(){if(!active)return;reset();active=false}
 return Object.freeze({dates,begin,act,list,openLetter,reset,close,snapshot});
}
