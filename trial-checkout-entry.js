'use strict';
(()=>{
 const link=document.getElementById('trial-entry');if(!link)return;
 const sync=()=>{link.href='/trial-checkout.html?plan='+(document.getElementById('annual')?.getAttribute('aria-pressed')==='true'?'annual':'monthly');};
 for(const id of ['monthly','annual'])document.getElementById(id)?.addEventListener('click',()=>queueMicrotask(sync));
 fetch('/api/member/trial-live-checkout',{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)}).then(async r=>{const d=await r.json();if(r.ok&&d.ok===true&&d.trialAvailable===true&&d.immediateOptionUnchanged===true){sync();link.hidden=false;link.style.removeProperty('display');}}).catch(()=>{});
})();
