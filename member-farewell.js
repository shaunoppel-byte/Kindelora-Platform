(()=>{
 'use strict';
 const name=document.getElementById('farewell-name'),state=document.getElementById('signout-state'),retry=document.getElementById('retry');
 const opts={credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}};
 let busy=false,generation=0;
 function clearName(){generation++;name.textContent='';}
 const canShow=seq=>seq===generation&&!document.hidden&&navigator.onLine!==false;
 async function finish(){
  if(busy)return;
  busy=true;clearName();const seq=generation;
  retry.hidden=true;state.textContent='Securely ending your session…';
  let preferred='';
  try{
   const r=await fetch('/api/member/me',opts);
   if(r.status===200){
    const data=await r.json();
    if(data.authenticated===true){
     const prefResponse=await fetch('/api/member/preferences',opts);
     if(prefResponse.ok){
      const prefData=await prefResponse.json();
      const value=typeof prefData.preferred_name==='string'?prefData.preferred_name.trim():'';
      if(value&&value.length<=40)preferred=value;
     }
    }
   }else if(r.status===401){state.textContent='You are already signed out.';return;}
   else{throw Error('session_unavailable');}
   const out=await fetch('/api/member/logout',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json','Content-Type':'application/json'},body:'{}'});
   if(!out.ok)throw Error('logout_failed');
   const verify=await fetch('/api/member/me',opts);
   if(verify.status!==401)throw Error('logout_unconfirmed');
   // A personalised goodbye is visible only after the same foreground
   // sign-out succeeds. Never re-display a previous name after hiding/retry.
   if(preferred&&canShow(seq))name.textContent=', '+preferred;
   state.textContent='You have signed out securely. Until next time. ♡';
  }catch{
   clearName();state.textContent='We could not confirm secure sign out. Please retry before leaving this device.';retry.hidden=false;
  }finally{busy=false;}
 }
 retry.addEventListener('click',finish);
 window.addEventListener('pagehide',clearName);
 window.addEventListener('pageshow',e=>{if(e.persisted)clearName();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clearName();});
 window.addEventListener('offline',clearName);
 finish();
})();
