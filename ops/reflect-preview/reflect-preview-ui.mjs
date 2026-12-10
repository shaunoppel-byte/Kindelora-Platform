// Synthetic preview only. Never pass real member data or actual voice services here.
export function mountSyntheticPreview(doc,win,controller){
 const ids=["draft","candidate","candidate-panel","sample-one","sample-two","capture","stop","cancel-voice","append","replace","discard-transcript","listen","read","approve","save","lock","status","phase","count"];
 const el=Object.fromEntries(ids.map(id=>[id,doc.getElementById("rf-"+id)]));
 if(ids.some(id=>!el[id]))throw Error("preview unavailable");
 let ended=false,busy=false,epoch=0;
 const setStatus=s=>{el.status.textContent=s};
 const render=()=>{
  const s=controller.snapshot(),closed=ended||s.phase==="closed",active=s.activity!==null,hasCandidate=s.candidate!==null,hasText=!!s.text.trim();
  el.draft.value=closed?"":s.text;el.candidate.textContent=closed?"":s.candidate??"";
  el["candidate-panel"].hidden=closed||!hasCandidate;
  el.count.textContent=closed?"0 characters":s.text.length+" characters";
  el.phase.textContent=closed?"Session closed":s.saving?"Saving fixture":active?s.activity==="capture"?"Simulated capture":"Simulated playback":s.phase==="approved"?"Approved":s.phase==="reviewed"?"Reviewed":"Draft";
  for(const id of ["sample-one","sample-two"])el[id].disabled=closed||busy||active||hasCandidate;
  el.capture.disabled=closed||busy||active||hasCandidate;
  el.stop.disabled=closed||s.activity!=="capture";
  el["cancel-voice"].disabled=closed||!active;
  for(const id of ["append","replace","discard-transcript"])el[id].disabled=closed||busy||active||!hasCandidate;
  for(const id of ["listen","read"])el[id].disabled=closed||busy||active||hasCandidate||!hasText;
  el.approve.disabled=closed||busy||active||hasCandidate||s.phase!=="reviewed";
  el.save.disabled=closed||busy||active||hasCandidate||s.phase!=="approved";
  el.lock.disabled=closed;
 };
 const clear=()=>{if(ended)return;ended=true;epoch++;busy=false;try{controller.lock()}finally{render();setStatus("Preview closed. Sample text cleared.")}};
 const handle=(id,fn)=>el[id].addEventListener("click",()=>{if(ended||el[id].disabled)return;try{fn();render()}catch{setStatus("This action is unavailable. Try another preview control.");render()}});
 const asyncAction=(fn,success)=>{const ticket=++epoch;busy=true;let p;try{p=fn();render()}catch{busy=false;setStatus("This action is unavailable.");render();return}Promise.resolve(p).then(()=>{if(!ended&&ticket===epoch){busy=false;render();setStatus(success)}},()=>{if(!ended&&ticket===epoch){busy=false;render();setStatus("Action cancelled or unavailable. Nothing was automatically saved.")}})};
 const rev=()=>controller.snapshot().draftRevision;
 const options={lang:"en-US",consent:true,stationary:true};
 handle("sample-one",()=>{controller.edit("Synthetic example: I noticed the morning sunlight and enjoyed a quiet cup of tea.");setStatus("Sample writing loaded. Review it when ready.")});
 handle("sample-two",()=>{controller.edit("Synthetic example: I finished a small task and made time for a walk.");setStatus("New sample loaded. Previous review and approval cleared.")});
 handle("capture",()=>asyncAction(()=>controller.capture(options),"Sample transcript ready. Choose append, replace or discard."));
 handle("stop",()=>{Promise.resolve(controller.stopCapture()).catch(()=>{if(!ended)setStatus("Capture is not ready to stop. Use cancel if needed.")})});
 handle("cancel-voice",()=>{epoch++;busy=false;controller.cancelVoice();setStatus("Simulation cancelled. Existing draft retained.")});
 handle("append",()=>{controller.acceptTranscript({mode:"append",confirmed:true});setStatus("Sample transcript appended. Review the new text.")});
 handle("replace",()=>{controller.acceptTranscript({mode:"replace",confirmed:true});setStatus("Sample transcript replaced the draft. Review again.")});
 handle("discard-transcript",()=>{controller.discardTranscript();setStatus("Sample transcript discarded.")});
 handle("listen",()=>asyncAction(()=>controller.listen(options),"Simulated playback finished; this is not actual audio. Explicit approval is still required."));
 handle("read",()=>{controller.read({revision:rev(),confirmed:true});setStatus("Sample marked reviewed. Approve only when ready.")});
 handle("approve",()=>{controller.approve({revision:rev(),confirmed:true});setStatus("Sample approved. Save is a separate step.")});
 handle("save",()=>asyncAction(()=>controller.save({revision:rev(),confirmed:true}),"Sample save simulated. No data has been stored."));
 handle("lock",clear);
 doc.addEventListener("visibilitychange",()=>{if(doc.hidden)clear()});
 win.addEventListener("pagehide",clear);
 if(doc.hidden)clear();else{render();setStatus("Choose a sample to explore the workflow. No personal information or real microphone access.");}
 return Object.freeze({clear});
}
export function createPreviewVoice(){
 let active=null,closed=false;
 const reject=()=>{throw Error("preview unavailable")};
 const operation=(kind,options)=>{
  if(closed||active)reject();
  let resolve,no;const result=new Promise((a,b)=>{resolve=a;no=b});result.catch(()=>{});
  const end=()=>{if(!active)return result;active=null;resolve(kind==="capture"?"Synthetic transcript: I took a moment to appreciate the little things.":Object.freeze({revision:options.revision,completed:true,method:"listen"}));return result};
  const cancel=()=>{if(active){active=null;no(Error("cancelled"))}};
  active={cancel};
  if(kind==="playback")Promise.resolve().then(end);
  return Object.freeze({result,stop:end});
 };
 return Object.freeze({start:async o=>operation("capture",o),playback:o=>operation("playback",o),lock:()=>{closed=true;active?.cancel()}});
}