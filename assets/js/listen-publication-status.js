(()=>{'use strict';
const status=document.getElementById('podcast-release-status');
if(!status)return;
const controller=new AbortController();
const timer=setTimeout(()=>controller.abort(),8000);
(async()=>{try{
 const response=await fetch('/api/public/podcast-catalogue',{credentials:'omit',cache:'no-store',signal:controller.signal});
 if(!response.ok)throw Error('unavailable');
 const data=await response.json();
 if(controller.signal.aborted||!Array.isArray(data.episodes))throw Error('invalid');
 const list=document.getElementById('reviewed-podcast-list');
 const episodes=data.episodes.filter(e=>e&&typeof e.id==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(e.id)&&e.id.length<=80&&typeof e.title==='string'&&typeof e.voice==='string');
 status.textContent=episodes.length?'Select a reviewed episode to check playback availability.':'No podcast recordings have been published yet. Enjoy the reading previews and separate guided reflection.';
 if(list)for(const e of episodes){const item=document.createElement('article'),title=document.createElement('h4'),button=document.createElement('button'),audio=document.createElement('audio'),notice=document.createElement('p');title.textContent=e.title;button.type='button';button.textContent='Check audio';audio.controls=true;audio.preload='none';audio.hidden=true;notice.setAttribute('role','status');notice.textContent=e.voice+(e.syntheticVoice===true?' · Synthetic narration':'');item.append(title,notice,button,audio);list.append(item);const url='/api/public/podcast-audio?id='+encodeURIComponent(e.id);button.addEventListener('click',async()=>{button.disabled=true;const probe=new AbortController();const timeout=setTimeout(()=>probe.abort(),8000);try{const r=await fetch(url,{method:'HEAD',credentials:'omit',cache:'no-store',signal:probe.signal});if(probe.signal.aborted||!r.ok||r.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='audio/mpeg')throw Error('unavailable');audio.src=url;audio.hidden=false;notice.textContent='Ready to listen.';}catch{notice.textContent='Recording unavailable. Please try again later.';}finally{clearTimeout(timeout);button.disabled=false;}});audio.addEventListener('error',()=>{audio.pause();audio.hidden=true;audio.removeAttribute('src');audio.load();notice.textContent='Playback unavailable. Please retry.';});}
}catch{status.textContent='Podcast publication status is temporarily unavailable. Reading previews remain available.';}finally{clearTimeout(timer);}})();
})();
