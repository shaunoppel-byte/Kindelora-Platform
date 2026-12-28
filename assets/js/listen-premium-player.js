(()=>{'use strict';
const get=id=>document.getElementById(id),a=get('sample-player'),panel=get('listen-player'),play=get('listen-play'),back=get('listen-back'),forward=get('listen-forward'),seek=get('listen-progress'),time=get('listen-time'),speed=get('listen-speed');
if(![a,panel,play,back,forward,seek,time,speed].every(Boolean)||typeof MutationObserver!=='function')return;
const format=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
function sync(){const ready=!a.hidden&&!!a.getAttribute('src');panel.hidden=!ready;a.classList.toggle('listen-native-fallback',ready);const duration=a.duration,valid=Number.isFinite(duration)&&duration>0;seek.disabled=back.disabled=forward.disabled=!valid;seek.max=valid?String(duration):'1';seek.value=valid?String(Math.min(duration,a.currentTime||0)):'0';time.textContent=valid?format(a.currentTime||0)+' / '+format(duration):'Duration not loaded';play.textContent=a.paused?'Play':'Pause';play.setAttribute('aria-label',a.paused?'Play reflection':'Pause reflection');}
play.addEventListener('click',async()=>{try{if(a.paused)await a.play();else a.pause();}catch{a.classList.remove('listen-native-fallback');panel.hidden=true;}});
function move(v){if(Number.isFinite(a.duration)&&a.duration>0)a.currentTime=Math.max(0,Math.min(a.duration,v));}
back.addEventListener('click',()=>move(a.currentTime-15));forward.addEventListener('click',()=>move(a.currentTime+15));seek.addEventListener('input',()=>move(Number(seek.value)));speed.addEventListener('change',()=>{const v=Number(speed.value);if([.75,1,1.25,1.5].includes(v))a.playbackRate=v;});
for(const event of ['loadedmetadata','durationchange','timeupdate','play','pause','ended','error','emptied'])a.addEventListener(event,sync);
new MutationObserver(sync).observe(a,{attributes:true,attributeFilter:['hidden','src']});sync();
})();