import {loadPrivateSession} from './private-session-client.mjs';
const $=id=>document.getElementById(id),audio=$('player'),status=$('status'),abort=new AbortController();
const id=new URLSearchParams(location.search).get('session')||'';
let session=null,closed=false;
const orb=$('breathing-orb'),note=$('orb-note');
const still=()=>orb.classList.remove('moving');
audio.addEventListener('playing',()=>{if(!closed&&!orb.hidden)orb.classList.add('moving');});
for(const event of ['pause','waiting','seeking','ended','error'])audio.addEventListener(event,still);
function end(){still();orb.hidden=true;note.hidden=true;closed=true;abort.abort();audio.pause();audio.removeAttribute('src');audio.load();audio.hidden=true;session=null;$('narrator').textContent='KINDELORA · WELLBEING';$('cue').textContent='';$('title').textContent='Your wellbeing session';$('stop').disabled=true;status.textContent='Session ended.';}
$('stop').onclick=end;
audio.addEventListener('timeupdate',()=>{if(!session)return;const cue=session.cues.findLast(([at])=>at<=audio.currentTime);$('cue').textContent=cue?.[1]||'';});
audio.addEventListener('error',()=>{if(closed)return;end();status.textContent='Audio is currently unavailable.';});
audio.addEventListener('ended',end);
window.addEventListener('pagehide',end);
document.addEventListener('visibilitychange',()=>{if(document.hidden)end();});
try{
 const result=await loadPrivateSession(id,{signal:abort.signal});
 if(!closed){session=result.session;$('narrator').textContent=session.mode==='recorded'?'KINDELORA · ORIGINAL RECORDING':'KINDELORA · SEREN';document.body.classList.toggle('reset',id.startsWith('reset-'));document.body.classList.toggle('breathe',id.startsWith('breathe-'));orb.hidden=session.mode==='recorded'||!id.startsWith('breathe-');note.hidden=orb.hidden;$('title').textContent=session.title;audio.src=result.audioUrl;audio.hidden=false;$('stop').disabled=false;status.textContent=session.mode==='recorded'?'Ready when you are. '+session.creator+' — '+session.attribution:'Ready when you are. Press play to begin.';}
}catch{if(!closed)status.textContent='This session is not available right now.';}
