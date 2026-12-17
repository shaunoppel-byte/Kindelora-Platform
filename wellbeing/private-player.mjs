import {timerDeadline,remainingSeconds,readableCues} from './player-comfort.mjs';
import {loadPrivateSession} from './private-session-client.mjs';
import {verifiedLibraryKey,readLibrary,changeLibrary} from './personal-library.mjs';
const $=id=>document.getElementById(id),audio=$('player'),status=$('status'),abort=new AbortController();
const params=new URLSearchParams(location.search),id=params.get('session')||'';
let session=null,closed=false,timer=null,deadline=null,accessExpiryTimer=null;
const timerChoice=$('sleep-timer'),timerStatus=$('timer-status'),options=$('playback-options'),elapsed=$('elapsed-time');
const countdown=$('timer-countdown'),quiet=$('quiet-view'),reading=$('reading-cues'),cueList=$('reading-cue-list');
function cancelTimer(){if(timer!==null){clearTimeout(timer);timer=null;}deadline=null;countdown.hidden=true;countdown.textContent='';}
function tickTimer(){if(closed||!session||deadline===null)return;const seconds=remainingSeconds(deadline,Date.now());if(seconds===0){end();status.textContent='Your session timer has finished.';return;}countdown.hidden=false;countdown.textContent='Time remaining: '+formatTime(seconds);timer=setTimeout(tickTimer,Math.min(1000,Math.max(1,deadline-Date.now())));}
function setTimer(){cancelTimer();if(closed||!session)return;const minutes=Number(timerChoice.value);deadline=[5,10,15,30].includes(minutes)?timerDeadline(minutes,Date.now()):null;if(deadline===null){timerStatus.textContent='Timer off. Playback stops when you leave this screen.';return;}timerStatus.textContent='Session ends in '+minutes+' minutes while this screen remains open.';tickTimer();}
quiet.addEventListener('click',()=>{if(closed||!session)return;const enabled=quiet.getAttribute('aria-pressed')!=='true';quiet.setAttribute('aria-pressed',String(enabled));quiet.textContent=enabled?'Exit quiet view':'Quiet view';document.body.classList.toggle('quiet-view',enabled);});
function showReading(){cueList.replaceChildren();const cues=readableCues(session?.cues,session?.duration);reading.hidden=!cues.length;for(const cue of cues){const li=document.createElement('li'),time=document.createElement('time'),copy=document.createElement('span');time.textContent=formatTime(cue.at);copy.textContent=cue.text;li.append(time,copy);cueList.append(li);}}
function clearReading(){reading.open=false;reading.hidden=true;cueList.replaceChildren();quiet.setAttribute('aria-pressed','false');quiet.textContent='Quiet view';document.body.classList.remove('quiet-view');}
timerChoice.addEventListener('change',setTimer);
const formatTime=value=>{const t=Math.max(0,Math.floor(value||0));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');};
const extra=$('player-extra'),art=$('player-art'),artFrame=$('player-art-frame'),toggle=$('play-toggle'),speed=$('speed-choice');
const syncToggle=()=>{toggle.textContent=audio.paused?'Play':'Pause';};
for(const event of ['play','pause','ended'])audio.addEventListener(event,syncToggle);
toggle.addEventListener('click',async()=>{if(closed||!session)return;try{if(audio.paused)await audio.play();else audio.pause();}catch{status.textContent='Playback could not start. Try the audio controls again.';}});
function skip(delta){if(closed||!session||!Number.isFinite(audio.duration))return;audio.currentTime=Math.max(0,Math.min(audio.duration,audio.currentTime+delta));}
$('skip-back').addEventListener('click',()=>skip(-15));
$('skip-ahead').addEventListener('click',()=>skip(15));
speed.addEventListener('change',()=>{const rate=Number(speed.value);if(!closed&&session&&[0.75,1,1.25].includes(rate))audio.playbackRate=rate;});
function listenedSeconds(){let total=0;for(let i=0;i<audio.played.length;i++)total+=Math.max(0,audio.played.end(i)-audio.played.start(i));return Math.min(session?.duration||0,86400,Math.floor(total));}
const personal=$('personal-playback'),savePosition=$('save-position'),resumePosition=$('resume-position'),personalStatus=$('personal-playback-status');
let libraryKey=null,personalBusy=false;
function clearPersonal(){libraryKey=null;personalBusy=false;personal.hidden=true;resumePosition.hidden=true;personalStatus.textContent='Saved on this device only.';}
async function loadPersonal(){try{
 const key=await verifiedLibraryKey({signal:abort.signal});
 if(closed||!session||document.hidden)return;
 const library=readLibrary(localStorage,key);
 if(!library.enabled)return;
 libraryKey=key;personal.hidden=false;resumePosition.hidden=!(library.resume?.id===id&&library.resume.seconds<session.duration);
 if(params.get('resume')==='1'&&!resumePosition.hidden){if(Number.isFinite(audio.duration))void positionAction(true);else audio.addEventListener('loadedmetadata',()=>{if(!closed&&audio.paused)void positionAction(true);},{once:true});}
}catch{clearPersonal();}}
async function positionAction(resume){
 if(!libraryKey||closed||!session||document.hidden||personalBusy)return;
 const key=libraryKey;personalBusy=true;
 try{
  const fresh=await verifiedLibraryKey({signal:abort.signal});
  if(closed||!session||document.hidden)return;
  if(fresh!==key){end();status.textContent='Your account has changed. Please reopen your session.';return;}
  const library=readLibrary(localStorage,key);
  if(!library.enabled){clearPersonal();return;}
  if(resume==='moment'){
   const seconds=listenedSeconds();if(!seconds){personalStatus.textContent='Listen to a little of the session first.';return;}
   changeLibrary(localStorage,key,{type:'recordMoment',id,day:new Date().toISOString().slice(0,10),seconds});
   personalStatus.textContent='Your listening moment is saved on this device.';
  }else if(resume){
   const seconds=library.resume?.id===id?library.resume.seconds:0;
   if(!seconds||seconds>=session.duration||!Number.isFinite(audio.duration)||seconds>=audio.duration){personalStatus.textContent='The saved position is not available yet. Start playback and try again.';return;}
   audio.currentTime=seconds;personalStatus.textContent='Saved position restored. Press play when ready.';
  }else{
   const seconds=Math.floor(audio.currentTime);
   if(!Number.isFinite(seconds)||seconds<=0||seconds>=session.duration){personalStatus.textContent='Start listening before saving a position.';return;}
   changeLibrary(localStorage,key,{type:'resume',id,seconds});resumePosition.hidden=false;personalStatus.textContent='Listening position saved on this device.';
  }
 }catch{if(!closed)personalStatus.textContent='Unable to access your saved position.';}
 finally{personalBusy=false;}
}
savePosition.addEventListener('click',()=>positionAction(false));
resumePosition.addEventListener('click',()=>positionAction(true));
$('save-moment').addEventListener('click',()=>positionAction('moment'));
const orb=$('breathing-orb'),note=$('orb-note');
const still=()=>orb.classList.remove('moving');
audio.addEventListener('playing',()=>{if(!closed&&!orb.hidden)orb.classList.add('moving');});
for(const event of ['pause','waiting','seeking','ended','error'])audio.addEventListener(event,still);
function end(){cancelTimer();clearReading();clearPersonal();extra.hidden=true;art.hidden=true;if(artFrame)artFrame.hidden=true;if(accessExpiryTimer!==null){clearTimeout(accessExpiryTimer);accessExpiryTimer=null;}speed.value='1';options.hidden=true;elapsed.hidden=true;timerChoice.value='0';still();orb.hidden=true;note.hidden=true;closed=true;abort.abort();audio.pause();audio.removeAttribute('src');audio.load();audio.hidden=true;session=null;$('narrator').textContent='KINDELORA · WELLBEING';$('cue').textContent='';$('title').textContent='Your wellbeing session';$('stop').disabled=true;status.textContent='Session ended.';}
$('stop').onclick=end;
audio.addEventListener('timeupdate',()=>{if(!session)return;elapsed.textContent=formatTime(audio.currentTime)+' / '+formatTime(Number.isFinite(audio.duration)?audio.duration:session.duration);const cue=session.cues.findLast(([at])=>at<=audio.currentTime);$('cue').textContent=cue?.[1]||'';});
audio.addEventListener('error',()=>{if(closed)return;end();status.textContent='Audio is currently unavailable.';});
audio.addEventListener('ended',end);
window.addEventListener('pagehide',end);
window.addEventListener('offline',end);
document.addEventListener('visibilitychange',()=>{if(document.hidden)end();});
try{
 const result=await loadPrivateSession(id,{signal:abort.signal});
 if(!closed&&result.expiresAtMs){if(result.expiresAtMs<=Date.now())throw Error("pass_expired");accessExpiryTimer=setTimeout(()=>{end();status.textContent="Your complimentary pass has ended.";},result.expiresAtMs-Date.now());}
 if(!closed){session=result.session;showReading();$('narrator').textContent=session.mode==='recorded'?'KINDELORA · ORIGINAL RECORDING':'KINDELORA · SEREN';document.body.classList.toggle('reset',id.startsWith('reset-'));document.body.classList.toggle('breathe',id.startsWith('breathe-'));document.body.classList.add('session-ready');orb.hidden=session.mode==='recorded'||!id.startsWith('breathe-');note.hidden=orb.hidden;$('title').textContent=session.title;audio.src=result.audioUrl;audio.hidden=false;extra.hidden=false;audio.playbackRate=1;if(params.get('resume')==='1')audio.preload='metadata';if(id.startsWith('breathe-'))art.src='../assets/Lavender%20Sunrise%20Over%20a%20Mountain%20Lake-1.png';else if(id.startsWith('reset-'))art.src='../assets/Sunlit%20Forest%20Path%20Through%20Verdant%20Woods-3.png';else if(id.startsWith('meditate-'))art.src='../assets/Ethereal%20Lotus%20at%20Sunset-4.png';else art.src='../assets/Moonlit%20Alpine%20Lake%20Reflection-2.png';art.hidden=false;if(artFrame)artFrame.hidden=false;options.hidden=false;elapsed.hidden=false;elapsed.textContent='0:00 / '+formatTime(session.duration);$('stop').disabled=false;status.textContent=session.mode==='recorded'?'Ready when you are. '+session.creator+' — '+session.attribution:'Ready when you are. Press play to begin.';void loadPersonal();}
}catch{if(!closed)status.textContent='This session is not available right now.';}
