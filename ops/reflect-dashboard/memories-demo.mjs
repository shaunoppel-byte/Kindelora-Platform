// Fictional entries, no actual vault or personal input.
export function createMemoriesDemo({discover,buildHistory}={}){
 const fail=()=>{throw Error("fictional memories unavailable")};
 if(typeof discover!=="function"||typeof buildHistory!=="function")fail();
 const rows=[
 ["m1","2026-12-10","Little victories","Courage","A small step I was proud to take today.",true],
 ["m2","2026-12-09","Gratitude","Gratitude","A quiet moment with a cup of tea.",false],
 ["m3","2026-12-09","Little victories","Courage","I made space for a difficult task.",true],
 ["m4","2026-12-07","Everyday moments","Nature","An imaginary afternoon walk among trees.",false],
 ["m5","2025-12-10","Everyday moments","Nature","A fictional summer garden memory.",true],
 ["m6","2024-12-10","Gratitude","Gratitude","A fictional celebration of friendship.",false]];
 const entries=Object.freeze(rows.map(([id,localDate,collection,tag,text,favorite])=>Object.freeze({id,localDate,collection,tags:Object.freeze([tag]),text,favorite,phase:"approved",revision:1,approvedRevision:1})));
 const anchor="2026-12-10",allIds=entries.map(e=>e.id);
 let active=true,view=null,allowed=new Set();
 const requireOpen=()=>{if(!active)fail()};
 function browse({mode="all",collection=null,tag=null,favoritesOnly=false,query=""}={}){
  requireOpen();if(!["all","on-this-day"].includes(mode)||![null,"Little victories","Gratitude","Everyday moments"].includes(collection)||![null,"Courage","Gratitude","Nature"].includes(tag)||typeof favoritesOnly!=="boolean"||!["","quiet","courage","nature","friendship"].includes(query))fail();
  const result=discover({unlocked:true,entries,anchor,selectedIds:allIds,mode,collection,tag,favoritesOnly,query});
  const filtered=result.items.map(i=>entries.find(e=>e.id===i.id));
  const history=buildHistory({unlocked:true,entries:filtered,from:"2024-12-10",to:anchor});
  allowed=new Set(history.timeline.map(i=>i.id));
  view=Object.freeze({total:result.total,timeline:Object.freeze(history.timeline.map(i=>{const e=entries.find(x=>x.id===i.id);return Object.freeze({...i,collection:e.collection,favorite:e.favorite})})),calendar:history.calendar});
  return view;
 }
 function read({id,revision,confirmed}={}){
  requireOpen();if(confirmed!==true||!allowed.has(id))fail();
  const e=entries.find(x=>x.id===id);if(!e||revision!==e.revision)fail();
  return Object.freeze({id:e.id,localDate:e.localDate,text:e.text});
 }
 const clear=()=>{requireOpen();view=null;allowed.clear()};
 const close=()=>{active=false;view=null;allowed.clear()};
 return Object.freeze({browse,read,clear,close,snapshot:()=>active?view:null});
}
