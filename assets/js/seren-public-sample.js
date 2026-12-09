(()=>{'use strict';
const player=document.getElementById('sample-player'),status=document.getElementById('sample-status');
const url='/api/public/seren-sample';
const controller=new AbortController();
let pending=true;
const unavailable=()=>{player.hidden=true;player.removeAttribute('src');status.textContent='Audio is not available right now. Enjoy the quiet text reflection below.';};
const timer=setTimeout(()=>{if(!pending)return;pending=false;controller.abort();unavailable();},8000);
player.addEventListener('error',()=>{if(pending){pending=false;clearTimeout(timer);controller.abort();}unavailable();});
status.textContent='Checking audio availability…';
fetch(url,{method:'HEAD',credentials:'omit',cache:'no-store',signal:controller.signal}).then(r=>{
 if(!pending)return;
 if(!r.ok||!r.headers.get('content-type')?.startsWith('audio/mpeg'))throw Error();
 pending=false;clearTimeout(timer);player.src=url;player.hidden=false;status.textContent='Listen when you are ready.';
}).catch(()=>{if(!pending)return;pending=false;clearTimeout(timer);unavailable();});
})();
