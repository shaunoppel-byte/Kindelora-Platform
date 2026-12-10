// Synthetic weekly report lifecycle. No rendering, storage or delivery of personal data.
export function createWeeklyReportController({readSource,makeSession,buildPreview,makeVoice,weekStart,selectedIds}={}){
 const fail=()=>{throw Error("weekly report operation rejected")};
 if(![readSource,makeSession,buildPreview,makeVoice].every(f=>typeof f==="function")||!Array.isArray(selectedIds)||selectedIds.length>100||new Set(selectedIds).size!==selectedIds.length)fail();
 const selection=Object.freeze(selectedIds.slice());
 let cached=null,view=null,closed=false,busy=false,voice=null;
 const session=makeSession({readSource:()=>cached,buildPreview});
 const lock=()=>{closed=true;cached=null;view=null;try{voice?.lock()}catch{}voice=null;try{session.act({type:"lock"})}catch{}};
 const assertOpen=()=>{if(closed)fail()};
 async function refresh(){
  assertOpen();
  let next;try{next=await readSource({weekStart,selectedIds:selection});assertOpen();
   if(!next||next.unlocked!==true||next.weekStart!==weekStart||!Array.isArray(next.selectedIds)||next.selectedIds.length!==selection.length||next.selectedIds.some((id,i)=>id!==selection[i]))fail();
  }catch{lock();fail()}
  cached=next;
 }
 const act=e=>{try{return session.act(e)}catch{lock();fail()}};
 const exclusive=async fn=>{assertOpen();if(busy)fail();busy=true;try{return await fn()}finally{busy=false}};
 const check=async()=>{if(!view)fail();await refresh();view=act({type:"check",revision:view.revision});return view};
 const begin=()=>exclusive(async()=>{if(view)fail();await refresh();try{view=session.begin();return view}catch{lock();fail()}});
 const edit=({revision,text}={})=>exclusive(async()=>{await check();if(revision!==view.revision||typeof text!=="string"||!text.trim()||text.length>20000)fail();view=act({type:"edit",revision,text});return view});
 const read=({revision,confirmed}={})=>exclusive(async()=>{await check();if(revision!==view.revision||view.phase!=="draft"||confirmed!==true)fail();view=act({type:"review",method:"read",revision,completed:true});return view});
 const approve=({revision,confirmed}={})=>exclusive(async()=>{await check();if(revision!==view.revision||view.phase!=="reviewed"||confirmed!==true)fail();view=act({type:"approve",revision,confirmed:true});return view});
 const play=({revision,consent,stationary,lang,approvedOnly=false}={})=>exclusive(async()=>{
  await check();
  if(revision!==view.revision||consent!==true||stationary!==true||(approvedOnly?view.phase!=="approved":view.phase!=="draft"))fail();
  const text=view.text;
  let completed;
  try{voice=makeVoice();const handle=voice.playback({text,revision,consent,stationary,lang});completed=await handle.result;assertOpen()}
  finally{try{voice?.lock()}catch{}voice=null}
  await check();
  if(view.revision!==revision||view.text!==text||completed?.revision!==revision||completed?.method!=="listen"||completed?.completed!==true)fail();
  if(!approvedOnly)view=act({type:"review",revision,method:"listen",completed:true});
  return view;
 });
 const prepare=({revision,purpose,confirmed,privacyAcknowledged}={})=>exclusive(async()=>{
  await check();
  if(revision!==view.revision||view.phase!=="approved"||confirmed!==true||!["local-pdf","encrypted-archive"].includes(purpose)||(purpose==="local-pdf"&&privacyAcknowledged!==true))fail();
  const payload=act({type:"prepare",revision,purpose,confirmed,privacyAcknowledged});
  lock();return payload;
 });
 return Object.freeze({begin,edit,read,approve,play,prepare,lock});
}
