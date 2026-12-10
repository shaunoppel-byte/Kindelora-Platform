// Synthetic private export session; not an authenticated or deployed security boundary.
export function createKeepsakeController({readSource,mode="life-story",year=null,chapters,title}={}){
 const fail=()=>{throw Error("keepsake operation rejected")};
 const label=x=>typeof x==="string"&&x.trim()===x&&x.length>0&&x.length<=120&&!/[\u0000-\u001f\u007f]/.test(x);
 const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 const validDate=x=>typeof x==="string"&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(Date.parse(x+"T00:00:00Z")).toISOString().slice(0,10)===x;
 if(typeof readSource!=="function"||!["life-story","year-in-reflection"].includes(mode)||(mode==="year-in-reflection"?!(Number.isInteger(year)&&year>=1000&&year<=9999):year!==null)||!label(title)||!Array.isArray(chapters)||chapters.length<1||chapters.length>20)fail();
 const plan=Object.freeze(chapters.map(c=>{
  if(!c||!label(c.title)||!Array.isArray(c.selectedIds)||!c.selectedIds.length||!c.selectedIds.every(id))fail();
  return Object.freeze({title:c.title,selectedIds:Object.freeze(c.selectedIds.slice())});
 }));
 const selectedIds=Object.freeze(plan.flatMap(c=>c.selectedIds));
 if(selectedIds.length>100||new Set(selectedIds).size!==selectedIds.length)fail();
 let current=null,binding=null,closed=false,busy=false;
 const lock=()=>{closed=true;current=null;binding=null};
 const assertOpen=()=>{if(closed)fail()};
 const exclusive=async fn=>{assertOpen();if(busy)fail();busy=true;try{return await fn()}finally{busy=false}};
 async function refresh(){
  try{
   assertOpen();const s=await readSource({selectedIds});assertOpen();
   if(!s||s.unlocked!==true||!id(s.sessionId)||!Array.isArray(s.entries)||s.entries.length!==selectedIds.length)fail();
   const entries=new Map();
   for(const e of s.entries){
    if(!e||!id(e.id)||entries.has(e.id)||!selectedIds.includes(e.id)||e.phase!=="approved"||!Number.isSafeInteger(e.revision)||e.revision<1||e.approvedRevision!==e.revision||!validDate(e.localDate)||typeof e.text!=="string"||!e.text.trim()||e.text.length>20000||(mode==="year-in-reflection"&&e.localDate.slice(0,4)!==String(year)))fail();
    entries.set(e.id,Object.freeze({id:e.id,revision:e.revision,localDate:e.localDate,text:e.text}));
   }
   const ordered=selectedIds.map(k=>entries.get(k));
   if(ordered.some(e=>!e)||ordered.reduce((n,e)=>n+e.text.length,0)>200000)fail();
   const next=JSON.stringify([s.sessionId,ordered]);
   if(binding!==null&&binding!==next)fail();binding=next;return entries;
  }catch{lock();fail()}
 }
 const begin=()=>exclusive(async()=>{
  if(current)fail();const entries=await refresh();
  current=Object.freeze({mode,year,title,note:"",revision:1,phase:"draft",chapters:Object.freeze(plan.map(c=>Object.freeze({title:c.title,entries:Object.freeze(c.selectedIds.map(k=>{const e=entries.get(k);return Object.freeze({localDate:e.localDate,text:e.text})}))})))});
  return current;
 });
 const edit=({revision,title:nextTitle,note,chapterTitles}={})=>exclusive(async()=>{
  if(!current)fail();await refresh();
  if(revision!==current.revision||!label(nextTitle)||typeof note!=="string"||note.length>10000||!Array.isArray(chapterTitles)||chapterTitles.length!==plan.length||!chapterTitles.every(label)||!Number.isSafeInteger(revision+1))fail();
  current=Object.freeze({...current,title:nextTitle,note,revision:revision+1,phase:"draft",chapters:Object.freeze(current.chapters.map((c,i)=>Object.freeze({...c,title:chapterTitles[i]})))});return current;
 });
 const review=({revision,confirmed}={})=>exclusive(async()=>{
  if(!current)fail();await refresh();if(revision!==current.revision||confirmed!==true||current.phase!=="draft")fail();
  current=Object.freeze({...current,phase:"reviewed"});return current;
 });
 const approve=({revision,confirmed}={})=>exclusive(async()=>{
  if(!current)fail();await refresh();if(revision!==current.revision||confirmed!==true||current.phase!=="reviewed")fail();
  current=Object.freeze({...current,phase:"approved"});return current;
 });
 const prepare=({revision,confirmed,privacyAcknowledged,purpose}={})=>exclusive(async()=>{
  if(!current)fail();await refresh();
  if(revision!==current.revision||confirmed!==true||privacyAcknowledged!==true||current.phase!=="approved"||!["local-print","portable-json"].includes(purpose))fail();
  const payload=Object.freeze({purpose,document:current});lock();return payload;
 });
 return Object.freeze({begin,edit,review,approve,prepare,lock});
}
