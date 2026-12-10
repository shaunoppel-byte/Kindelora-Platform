// Synthetic optional journal experiences; no scheduling, network, or timed access controls.
export function createSignatureExperiences(){
 const fail=()=>{throw Error("signature experience unavailable")};
 const templates=Object.freeze([
  Object.freeze({kind:"future-self",title:"A Letter to My Future Self",hint:"What would you like your future self to remember?",collection:"Future Self"}),
  Object.freeze({kind:"victory",title:"My Little Victories",hint:"What is one thing you are proud of, however small?",collection:"Little Victories"}),
  Object.freeze({kind:"gratitude",title:"The Gratitude Collection",hint:"What or who brought something good into your day?",collection:"Gratitude"}),
  Object.freeze({kind:"memory",title:"Moments That Mattered",hint:"What made this moment worth remembering?",collection:"Meaningful Moments"}),
  Object.freeze({kind:"legacy",title:"My Personal Legacy",hint:"What piece of wisdom or memory would you like to preserve?",collection:"Personal Legacy"}),
  Object.freeze({kind:"intention",title:"A Kinder Tomorrow",hint:"What small intention would feel kind to yourself tomorrow?",collection:"Intentions"})
 ]);
 const validDate=x=>typeof x==="string"&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(Date.parse(x+"T00:00:00Z")).toISOString().slice(0,10)===x;
 function validate(value,localDate){
  if(!validDate(localDate)||!value||Object.keys(value).length!==2||!Object.hasOwn(value,"kind")||!Object.hasOwn(value,"revisitOn")||!templates.some(t=>t.kind===value.kind))fail();
  if(value.kind==="future-self"){if(!validDate(value.revisitOn)||value.revisitOn<=localDate)fail()}
  else if(value.revisitOn!==null)fail();
  return Object.freeze({kind:value.kind,revisitOn:value.revisitOn});
 }
 function choose({kind,localDate,revisitOn=null,confirmed,showPrompt=false}={}){
  if(confirmed!==true||typeof showPrompt!=="boolean")fail();
  const signature=validate({kind,revisitOn},localDate),t=templates.find(t=>t.kind===kind);
  return Object.freeze({signature,organisation:Object.freeze({collection:t.collection,favorite:false,tags:Object.freeze([])}),title:t.title,prompt:showPrompt?t.hint:null});
 }
 function discover({unlocked,entries,selectedIds,anchor,kind=null,dueOnly=false,confirmed,limit=50}={}){
  if(unlocked!==true||confirmed!==true||!validDate(anchor)||!Array.isArray(entries)||entries.length>10000||!Array.isArray(selectedIds)||selectedIds.length>10000||new Set(selectedIds).size!==selectedIds.length||!Number.isSafeInteger(limit)||limit<1||limit>100||typeof dueOnly!=="boolean"||(kind!==null&&!templates.some(t=>t.kind===kind))||(dueOnly&&kind!=="future-self"))fail();
  const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
  const index=new Map(),items=[];
  for(const e of entries){if(!e||!id(e.id)||index.has(e.id))fail();index.set(e.id,e)}
  for(const key of selectedIds){
   const e=index.get(key);
   if(!id(key)||!e||e.phase!=="approved"||!Number.isSafeInteger(e.revision)||e.revision<1||e.approvedRevision!==e.revision||!validDate(e.localDate))fail();
   if(e.signature===null)continue;
   const s=validate(e.signature,e.localDate);
   if(e.localDate>anchor||(kind!==null&&s.kind!==kind)||(dueOnly&&s.revisitOn>anchor))continue;
   items.push(Object.freeze({id:e.id,revision:e.revision,localDate:e.localDate,kind:s.kind,revisitOn:s.revisitOn}));
  }
  items.sort((a,b)=>a.localDate>b.localDate?-1:a.localDate<b.localDate?1:a.id<b.id?-1:a.id>b.id?1:0);
  return Object.freeze({total:items.length,items:Object.freeze(items.slice(0,limit))});
 }
 return Object.freeze({templates,validate,choose,discover});
}
