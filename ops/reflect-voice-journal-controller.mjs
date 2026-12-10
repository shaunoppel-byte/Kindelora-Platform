// Synthetic UI/controller contract; requires trusted lifecycle, real voice and vault integration before release.
export function createVoiceJournalController({draft,makeVoice}={}){
 const fail=()=>{throw Error("voice journal operation rejected")};
 if(!draft||!["action","save","discard"].every(k=>typeof draft[k]==="function")||typeof makeVoice!=="function")fail();
 let view=Object.freeze({phase:"draft",draftRevision:0,text:""}),candidate=null,active=null,closed=false,saving=false;
 const ready=()=>{if(closed||saving)fail()};
 const cancel=()=>{const old=active;active=null;if(old){try{old.voice.lock()}catch{}}};
 const clear=()=>{candidate=null;cancel();view=Object.freeze({phase:"closed",draftRevision:0,text:""});closed=true;draft.discard()};
 const snapshot=()=>Object.freeze({...view,candidate:closed?null:candidate,activity:active?.kind??null,saving});
 const edit=text=>{ready();cancel();candidate=null;view=draft.action({type:"edit",text});return snapshot()};
 const beginOperation=kind=>{ready();if(active||candidate!==null)fail();const voice=makeVoice();if(!voice||typeof voice.lock!=="function")fail();const token={kind,voice};active=token;return token};
 const current=token=>{ready();if(active!==token)fail()};
 const finish=token=>{if(active===token){active=null;try{token.voice.lock()}catch{}}};
 async function capture(options){
  const token=beginOperation("capture");
  try{
   const handle=await token.voice.start(options);
   current(token);token.handle=handle;
   const text=await handle.result;
   current(token);
   if(typeof text!=="string"||!text.trim()||text.length>20000)fail();
   candidate=text;
  }finally{finish(token)}
  return snapshot();
 }
 function stopCapture(){ready();if(active?.kind!=="capture"||!active.handle)fail();return active.handle.stop().then(()=>undefined)}
 function acceptTranscript({mode,confirmed}={}){
  ready();if(active||candidate===null||confirmed!==true||!["replace","append"].includes(mode))fail();
  const next=mode==="append"&&view.text?view.text+"\n"+candidate:candidate;
  if(next.length>20000)fail();
  const nextView=draft.action({type:"edit",text:next});candidate=null;view=nextView;return snapshot();
 }
 function discardTranscript(){ready();candidate=null;return snapshot()}
 async function listen(options){
  ready();if(!view.text.trim()||view.draftRevision<1)fail();
  const revision=view.draftRevision,text=view.text;
  const token=beginOperation("playback");
  try{
   const handle=token.voice.playback({...options,text,revision});token.handle=handle;
   const completion=await handle.result;
   current(token);
   if(view.draftRevision!==revision||view.text!==text||completion?.revision!==revision||completion?.completed!==true||completion?.method!=="listen")fail();
   view=draft.action({type:"review",revision,method:"listen",completed:true});
  }finally{finish(token)}
  return snapshot();
 }
 function read({revision,confirmed}={}){
  ready();if(active||candidate!==null||revision!==view.draftRevision||confirmed!==true)fail();
  view=draft.action({type:"review",revision,method:"read",completed:true});return snapshot();
 }
 function approve({revision,confirmed}={}){
  ready();if(active||candidate!==null||revision!==view.draftRevision||confirmed!==true)fail();
  view=draft.action({type:"approve",revision,confirmed:true});return snapshot();
 }
 async function save({revision,confirmed}={}){
  ready();if(active||candidate!==null||view.phase!=="approved"||revision!==view.draftRevision||confirmed!==true)fail();
  saving=true;
  try{const receipt=await draft.save(revision);if(closed)fail();closed=true;view=Object.freeze({phase:"closed",draftRevision:0,text:""});return receipt}
  catch{clear();fail()}finally{saving=false}
 }
 return Object.freeze({snapshot,edit,capture,stopCapture,cancelVoice:()=>{ready();cancel();return snapshot()},acceptTranscript,discardTranscript,listen,read,approve,save,lock:clear});
}
