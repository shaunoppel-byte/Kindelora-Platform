import {loadPrivateSession} from './private-session-client.mjs';
const $=id=>document.getElementById(id),audio=$('player'),status=$('status'),abort=new AbortController();
const id=new URLSearchParams(location.search).get('session')||'';
let session=null,closed=false,timer=null;
const timerChoice=$('sleep-timer'),timerStatus=$('timer-status'),options=$('playback-options'),elapsed=$('elapsed-time');
function cancelTimer(){if(timer!==null){clearTimeout(timer);timer=null;}}
function setTimer(){cancelTimer();if(closed||!session)return;const minutes=Number(timerChoice.value);if(![5,10,15,30].includes(minutes)){timerStatus.textContent='Timer off. Playback stops when you leave this screen.';return;}timerStatus.textContent='Session ends in '+minutes+' minutes while this screen remains open.';timer=setTimeout(()=>{if(!closed){end();status.textContent='Your session timer has finished.';}},minutes*60000);}
timerChoice.addEventListener('change',setTimer);
const formatTime=value=>{const t=Math.max(0,Math.floor(value||0));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0');};
const orb=$('breathing-orb'),note=$('orb-note');
const still=()=>orb.classList.remove('moving');
audio.addEventListener('playing',()=>{if(!closed&&!orb.hidden)orb.classList.add('moving');});
for(const event of ['pause','waiting','seeking','ended','error'])audio.addEventListener(event,still);
function end(){cancelTimer();options.hidden=true;elapsed.hidden=true;timerChoice.value='0';still();orb.hidden=true;note.hidden=true;closed=true;abort.abort();audio.pause();audio.removeAttribute('src');audio.load();audio.hidden=true;session=null;$('narrator').textContent='KINDELORA · WELLBEING';$('cue').textContent='';$('title').textContent='Your wellbeing session';$('stop').disabled=true;status.textContent='Session ended.';}
$('stop').onclick=end;
audio.addEventListener('timeupdate',()=>{if(!session)return;elapsed.textContent=formatTime(audio.currentTime)+' / '+formatTime(Number.isFinite(audio.duration)?audio.duration:session.duration);const cue=session.cues.findLast(([at])=>at<=audio.currentTime);$('cue').textContent=cue?.[1]||'';});
audio.addEventListener('error',()=>{if(closed)return;end();status.textContent='Audio is currently unavailable.';});
audio.addEventListener('ended',end);
window.addEventListener('pagehide',end);
document.addEventListener('visibilitychange',()=>{if(document.hidden)end();});
try{
 const result=await loadPrivateSession(id,{signal:abort.signal});
 if(!closed){session=result.session;$('narrator').textContent=session.mode==='recorded'?'KINDELORA · ORIGINAL RECORDING':'KINDELORA · SEREN';document.body.classList.toggle('reset',id.startsWith('reset-'));document.body.classList.toggle('breathe',id.startsWith('breathe-'));orb.hidden=session.mode==='recorded'||!id.startsWith('breathe-');note.hidden=orb.hidden;$('title').textContent=session.title;audio.src=result.audioUrl;audio.hidden=false;options.hidden=false;elapsed.hidden=false;elapsed.textContent='0:00 / '+formatTime(session.duration);$('stop').disabled=false;status.textContent=session.mode==='recorded'?'Ready when you are. '+session.creator+' — '+session.attribution:'Ready when you are. Press play to begin.';}
}catch{if(!closed)status.textContent='This session is not available right now.';}
