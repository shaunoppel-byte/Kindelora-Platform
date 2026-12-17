'use strict';
(()=>{
 const status=document.getElementById('cx-trial-availability'),link=document.getElementById('cx-trial-available-link');
 if(!status||!link)return;
 let revision=0,controller;
 const reset=()=>{revision++;controller?.abort();link.hidden=true;status.textContent='The PLUS trial is not available to start for this visit.';};
 const check=async()=>{
  reset();
  if(document.hidden||!navigator.onLine||document.body.classList.contains('kc-plus-visible'))return;
  const request=revision,requestController=new AbortController();controller=requestController;
  const timer=setTimeout(()=>requestController.abort(),8000);
  try{
   const response=await fetch('/api/member/trial-live-checkout',{method:'GET',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},signal:requestController.signal});
   const data=await response.json();
   if(request!==revision||document.hidden||!navigator.onLine||document.body.classList.contains('kc-plus-visible'))return;
   if(response.ok&&data.ok===true&&data.trialAvailable===true&&data.immediateOptionUnchanged===true){
    status.textContent='Your account is eligible to review the seven-day PLUS trial. Your trial begins only after verified setup.';
    link.hidden=false;
   }
  }catch{}finally{clearTimeout(timer);}
 };
 window.addEventListener('pagehide',reset);window.addEventListener('offline',reset);window.addEventListener('online',check);
 document.addEventListener('visibilitychange',()=>document.hidden?reset():check());
 window.addEventListener('pageshow',e=>{if(e.persisted)check()});
 check();
})();
