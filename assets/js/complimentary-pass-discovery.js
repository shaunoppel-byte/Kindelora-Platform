// The offer is promoted only on an affirmative, fresh server response.
(()=>{'use strict';
 const links=[...document.querySelectorAll('[data-complimentary-offer]')],notes=[...document.querySelectorAll('[data-complimentary-note]')];
 if(!links.length)return;
 let seq=0,controller;
 const clear=()=>{seq++;controller?.abort();for(const link of links){link.textContent=link.dataset.defaultLabel;link.href=link.dataset.defaultHref;}for(const n of notes)n.hidden=true;};
 async function check(){
  clear();if(document.hidden||navigator.onLine===false)return;
  const id=seq;controller=new AbortController();const current=controller,timer=setTimeout(()=>current.abort(),8000);
  try{const r=await fetch('/api/member/complimentary-trial',{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'},signal:current.signal});if(!r.ok)return;const d=await r.json();
   if(id!==seq||document.hidden||navigator.onLine===false||document.body.classList.contains('kc-plus-visible')||d.termsVersion!=='kin-card-free-trial-v1'||!['eligible','sign_in'].includes(d.state))return;
   for(const link of links){link.textContent=link.dataset.eligibleLabel||'Start My FREE 7-Day Trial';link.href='/complimentary-pass.html';}
   for(const n of notes)n.hidden=false;
  }catch{}finally{clearTimeout(timer);}
 }
 window.addEventListener('pagehide',clear);window.addEventListener('pageshow',e=>{if(e.persisted)check();});document.addEventListener('visibilitychange',()=>document.hidden?clear():check());window.addEventListener('offline',clear);window.addEventListener('online',check);check();
})();
