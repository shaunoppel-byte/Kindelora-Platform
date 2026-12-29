(()=>{'use strict';
const player=document.getElementById('sample-player'),status=document.getElementById('sample-status');
if(!player||!status)return;
const url='/api/public/seren-sample';
const retry=document.createElement('button');
retry.type='button';retry.textContent='Retry audio';retry.hidden=true;
status.insertAdjacentElement('afterend',retry);
let generation=0,controller,timer,state='idle';
function unavailable(){
 state='unavailable';clearTimeout(timer);controller?.abort();
 player.pause();player.hidden=true;player.removeAttribute('src');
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
 clearTimeout(timer);state='ready';player.src=url;player.hidden=false;
 retry.hidden=true;retry.disabled=false;status.textContent='Listen when you are ready.';
 }catch{if(attempt===generation&&state==='checking')unavailable();}
}
player.addEventListener('error',()=>{if(state==='ready')unavailable();});
player.addEventListener('playing',()=>{if(state==='ready')status.textContent='Playing One Kind Moment.';});
player.addEventListener('ended',()=>{if(state==='ready')status.textContent='Reflection complete. Listen again whenever you wish.';});
retry.addEventListener('click',check);
check();
})();
