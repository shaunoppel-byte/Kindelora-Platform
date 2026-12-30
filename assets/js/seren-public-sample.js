(()=>{'use strict';
const player=document.getElementById('sample-player'),status=document.getElementById('sample-status');
if(!player||!status)return;
const url='/api/public/seren-sample';
const retry=document.createElement('button');
retry.type='button';retry.textContent='Retry audio';retry.hidden=true;
status.insertAdjacentElement('afterend',retry);
const controls=document.createElement('div');
controls.hidden=true;
const back=document.createElement('button'),forward=document.createElement('button'),speed=document.createElement('button');
const rates=[1,1.25,1.5,0.75];
for(const [button,label] of [[back,'Back 15 seconds'],[forward,'Forward 15 seconds'],[speed,'Speed: 1×']]){
 button.type='button';button.textContent=label;controls.appendChild(button);
}
retry.insertAdjacentElement('afterend',controls);
function seek(delta){
 if(state!=='ready'||!Number.isFinite(player.duration)||!Number.isFinite(player.currentTime))return;
 player.currentTime=Math.max(0,Math.min(player.duration,player.currentTime+delta));
}
back.addEventListener('click',()=>seek(-15));
forward.addEventListener('click',()=>seek(15));
speed.addEventListener('click',()=>{
 if(state!=='ready')return;
 const rate=rates[(rates.indexOf(player.playbackRate)+1)%rates.length];
 player.playbackRate=rate;speed.textContent='Speed: '+rate+'×';
});
let generation=0,controller,timer,state='idle';
function unavailable(){
 state='unavailable';clearTimeout(timer);controller?.abort();
 player.pause();player.hidden=true;controls.hidden=true;player.removeAttribute('src');
 if(typeof player.load==='function')player.load();
 status.textContent='Audio is not available right now. You can retry or enjoy the quiet text reflection below.';
 retry.hidden=false;retry.disabled=false;
}
async function check(){
 const attempt=++generation;
 controller?.abort();if(timer!==undefined)clearTimeout(timer);
 controller=new AbortController();state='checking';
 retry.disabled=true;player.hidden=true;
 status.textContent='Checking audio availability…';
 timer=setTimeout(()=>{if(attempt===generation&&state==='checking')unavailable();},8000);
 try{
 const response=await fetch(url,{method:'HEAD',credentials:'omit',cache:'no-store',signal:controller.signal});
 if(attempt!==generation||state!=='checking')return;
 if(!response.ok||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='audio/mpeg')throw Error('Unavailable');
 clearTimeout(timer);state='ready';player.src=url;player.hidden=false;controls.hidden=false;
 retry.hidden=true;retry.disabled=false;status.textContent='Listen when you are ready.';
 }catch{if(attempt===generation&&state==='checking')unavailable();}
}
player.addEventListener('error',()=>{if(state==='ready')unavailable();});
player.addEventListener('playing',()=>{if(state==='ready')status.textContent='Playing One Kind Moment.';});
player.addEventListener('ended',()=>{if(state==='ready')status.textContent='Reflection complete. Listen again whenever you wish.';});
retry.addEventListener('click',check);
check();
})();
