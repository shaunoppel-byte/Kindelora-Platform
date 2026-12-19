(()=>{
 'use strict';
 const by=id=>document.getElementById(id),loading=by('loading'),content=by('welcome-content'),name=by('member-name'),greeting=by('welcome-greeting'),membership=by('membership-state'),signout=by('signout');
 let generation=0,busy=false,pending=false,leaving=false;
 const visible=()=>!document.hidden&&navigator.onLine!==false;
 const current=seq=>seq===generation&&visible()&&!leaving;
 function clear(message){
  generation++;greeting.textContent='Welcome to';name.textContent='KINDELORA';content.hidden=true;signout.hidden=true;signout.disabled=true;
  delete membership.dataset.confirmedPaid;membership.textContent='';loading.hidden=false;loading.textContent=message;
 }
 const get=async url=>{
  const r=await fetch(url,{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'}});
  let data={};try{data=await r.json()}catch{}return {status:r.status,data};
 };
 async function init(){
  if(!visible()||leaving)return;
  if(busy){pending=true;return;}
  clear('Preparing your welcome…');const seq=generation;busy=true;
  try{
   const session=await get('/api/member/me');if(!current(seq))return;
   if(session.status===401){location.replace('/plus-account.html');return;}
   if(session.status!==200||session.data?.authenticated!==true){loading.textContent='We could not verify your session. Please refresh this page.';return;}
   const prefs=await get('/api/member/preferences');if(!current(seq))return;
   if(prefs.status===401||prefs.status===403){clear('Your session could not be verified. Please sign in again.');return;}
   const preferred=prefs.status===200&&typeof prefs.data?.preferred_name==='string'?prefs.data.preferred_name.trim():'';
   const personalised=preferred&&preferred.length<=40;
   greeting.textContent=personalised?'Welcome back,':'Welcome to';
   name.textContent=personalised?preferred:'KINDELORA';content.hidden=false;loading.hidden=true;signout.hidden=false;signout.disabled=false;
   membership.textContent='Checking your membership…';
   try{
    const ent=await get('/api/member/entitlement');if(!current(seq))return;
    if(ent.status===401){clear('Your session has ended. Please sign in again.');return;}
    if(ent.status===200&&ent.data?.authenticated===true&&ent.data.plus===true){
     if(ent.data.reason==='active')membership.dataset.confirmedPaid='true';
     membership.textContent=ent.data.reason==='complimentary_trial'?'Your complimentary PLUS trial is active. No card or automatic billing.':'Your KINDELORA PLUS membership is active. Welcome back.';
    }
    else if(ent.status===200&&ent.data?.authenticated===true&&ent.data.plus===false&&ent.data.reason!=='unavailable')membership.textContent='Your free space is always here. Explore PLUS whenever you feel ready.';
    else membership.textContent='Your membership status could not be confirmed. Please refresh to check again.';
   }catch{if(current(seq))membership.textContent='Your membership status could not be confirmed. Please refresh to check again.';}
  }catch{if(current(seq))clear('We could not connect to your account. Please refresh this page.');}
  finally{busy=false;if(pending){pending=false;void init();}}
 }
 signout.addEventListener('click',()=>{if(signout.disabled||signout.hidden)return;leaving=true;clear('Opening your secure sign-out…');location.assign('/member-farewell.html');});
 window.addEventListener('pagehide',()=>clear('Private welcome hidden.'));
 window.addEventListener('pageshow',e=>{if(e.persisted){leaving=false;void init();}});
 document.addEventListener('visibilitychange',()=>document.hidden?clear('Private welcome hidden.'):void init());
 window.addEventListener('offline',()=>clear('You are offline. Your private welcome is hidden.'));
 window.addEventListener('online',init);init();
})();
