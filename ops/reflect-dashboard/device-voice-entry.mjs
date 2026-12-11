import {createDeviceVoiceTrial} from "./device-voice-trial.mjs";
import {createLocalVoice} from "../reflect-local-voice.mjs";
import {createVoiceJournalController} from "../reflect-voice-journal-controller.mjs";
import {start,transition} from "../reflect-review-prototype.mjs";
const $=id=>document.getElementById(id);
const environment=()=>window.isSecureContext===true&&!document.hidden&&window.top===window;
const trial=createDeviceVoiceTrial({makeVoice:()=>createLocalVoice({Recognition:window.SpeechRecognition,SpeechUtterance:window.SpeechSynthesisUtterance,synthesis:window.speechSynthesis,setTimer:(f,n)=>setTimeout(f,n),clearTimer:i=>clearTimeout(i)}),makeController:createVoiceJournalController,start,transition,environment});
let ended=false,epoch=0,checking=false;
const options=()=>({consent:$("consent").checked,stationary:$("stationary").checked,sampleOnly:$("sample-only").checked});
const allowed=()=>Object.values(options()).every(x=>x===true);
function render(){const s=trial.snapshot(),blocked=ended||s.closed,active=s.activity!==null,candidate=s.candidate!==null;
 for(const id of ["consent","stationary","sample-only"])$(id).disabled=blocked;
 $("check").disabled=blocked||checking||active;$("capture").disabled=blocked||checking||active||candidate||!s.ready||!allowed();
 $("stop").disabled=blocked||s.activity!=="capture";$("cancel").disabled=blocked||!active;
 $("candidate-panel").hidden=blocked||!candidate;$("candidate").textContent=blocked?"":s.candidate||"";
 for(const id of ["append","replace","discard"])$(id).disabled=blocked||active||!candidate;
 $("sample").disabled=blocked||checking||active||candidate;$("draft").value=blocked?"":s.text||"";
 $("listen").disabled=blocked||checking||active||candidate||!s.text||!allowed();$("read").disabled=blocked||checking||active||candidate||!s.text;
 $("approve").disabled=blocked||checking||active||candidate||s.phase!=="reviewed";$("close").disabled=blocked;
 $("phase").textContent=blocked?"Test closed":s.activity||s.phase;
 $("readiness").textContent=blocked?"Test closed":checking?"Checking device support…":s.checked?(s.ready?"Browser reports local recognition available.":"Local recognition unavailable or not confirmed. Use written sample instead."):"Readiness not checked.";
}
function act(fn){if(ended)return;try{fn();render()}catch{$("status").textContent="Test action unavailable.";if(!environment())close();else render()}}
function asyncAct(fn,label){if(ended)return;const ticket=++epoch;let p;try{p=fn();render()}catch{$("status").textContent="Test action unavailable.";if(!environment())close();else render();return}Promise.resolve(p).then(()=>{if(!ended&&ticket===epoch){checking=false;render();$("status").textContent=label}},()=>{if(!ended&&ticket===epoch){checking=false;if(!environment())close();else{render();$("status").textContent="Test cancelled or unavailable. No remote fallback."}}})}
$("check").onclick=()=>{checking=true;asyncAct(()=>trial.check(),"Readiness check finished.")};
$("capture").onclick=()=>asyncAct(()=>trial.capture(options()),"Device transcript ready for review.");
$("stop").onclick=()=>{try{trial.stop().catch(()=>{if(!ended)$("status").textContent="Capture could not finish."})}catch{$("status").textContent="Capture is not ready to stop."}};
$("cancel").onclick=()=>act(()=>{epoch++;trial.cancel()});
$("sample").onclick=()=>act(()=>trial.useSample());$("append").onclick=()=>act(()=>trial.accept("append"));$("replace").onclick=()=>act(()=>trial.accept("replace"));$("discard").onclick=()=>act(()=>trial.discard());
$("listen").onclick=()=>asyncAct(()=>trial.listen(options()),"Device reported playback complete.");$("read").onclick=()=>act(()=>trial.read());$("approve").onclick=()=>act(()=>trial.approve());
for(const id of ["consent","stationary","sample-only"])$(id).onchange=()=>{if(!allowed()&&trial.snapshot().activity){epoch++;act(()=>trial.cancel())}render()};
function close(){if(ended)return;ended=true;epoch++;checking=false;trial.close();render();$("status").textContent="Test closed. Temporary displayed text cleared."}
$("close").onclick=close;window.addEventListener("pagehide",close);document.addEventListener("visibilitychange",()=>{if(document.hidden)close()});if(!environment())close();else{render();$("status").textContent="Choose fictional test controls when ready."}
