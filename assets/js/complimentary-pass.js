// No browser authority: the server checks each claim and every protected request.
(()=>{'use strict';
 const $=id=>document.getElementById(id),status=$('pass-status'),start=$('pass-start'),end=$('pass-end'),guest=$('pass-guest'),active=$('pass-active'),expired=$('pass-expired'),retry=$('pass-retry'),fallback=$('pass-fallback');
 let generation=0,controller,expiryTimer,busy=false,memberId=null,terms=null;
 const reset=text=>{
  generation++;controller?.abort();clearTimeout(expiryTimer);memberId=null;terms=null;busy=false;
  for(const e of [guest,start,active,expired,retry])e.hidden=true;
  for(const f of [start,end]){f.reset();f.querySelector('button').disabled=false;}
  active.querySelector('details').open=false;$('pass-expiry').textContent='';fallback.hidden=false;
  status.textContent=text;
 };
 const visible=()=>!document.hidden&&navigator.onLine!==false;
 const knownTerms='kin-card-free-trial-v1';
 function render(data){
  if(!data||typeof data.state!=='string')throw Error('unavailable');
  memberId=typeof data.memberId==='string'?data.memberId:null;terms=data.termsVersion===knownTerms?knownTerms:null;
  if(data.state==='sign_in'&&terms){status.textContent='The complimentary pass is open to eligible new PLUS members. Sign in to check your account.';guest.hidden=false;}
  else if(data.state==='eligible'&&memberId&&terms){status.textContent='Your account is eligible. Your seven complete days begin only when you confirm.';start.hidden=false;}
  else if(data.state==='active'&&memberId&&terms&&Number.isSafeInteger(data.expiresAtMs)&&data.expiresAtMs>Date.now()){
   status.textContent='Your complimentary PLUS trial is active.';active.hidden=false;fallback.hidden=true;
   $('pass-expiry').textContent=new Intl.DateTimeFormat(undefined,{dateStyle:'long',timeStyle:'short'}).format(data.expiresAtMs)+' (your local time)';
   expiryTimer=setTimeout(check,Math.min(data.expiresAtMs-Date.now()+20,120000));
  }else if(data.state==='ended'||data.state==='expired'){status.textContent=data.state==='ended'?'Your complimentary pass has ended.':'Your seven complimentary days are complete.';expired.hidden=false;fallback.hidden=true;}
  else if(data.state==='not_eligible'){status.textContent='This one-time complimentary pass is not available for your account. Your other membership access is unchanged.';fallback.hidden=false;}
  else{status.textContent='The complimentary pass is not available to start right now. Please check back.';retry.hidden=false;}
 }
 async function call(method,body,signal){
  const r=await fetch('/api/member/complimentary-trial',{method,credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal});
  if(!r.ok&&method==='GET')throw Error('unavailable');
  const d=await r.json();return {ok:r.ok,data:d};
 }
 async function check(){
  reset('Checking availability securely…');if(!visible()){status.textContent='Reconnect to check your pass securely.';return;}
  const seq=generation;controller=new AbortController();const current=controller,timeout=setTimeout(()=>current.abort(),8000);
  try{const {data}=await call('GET',null,current.signal);if(seq===generation&&visible())render(data);}
  catch{if(seq===generation){status.textContent='We could not check your pass. Please try again.';retry.hidden=false;}}
  finally{clearTimeout(timeout);}
 }
 async function act(event,action){
  event.preventDefault();
  const f=event.currentTarget;if(busy||!visible()||!f.querySelector('input').checked||!memberId||!terms)return;
  const seq=generation;busy=true;clearTimeout(expiryTimer);f.querySelector('button').disabled=true;controller?.abort();controller=new AbortController();const current=controller,timeout=setTimeout(()=>current.abort(),8000);
  status.textContent=action==='start'?'Activating your complimentary pass…':'Ending your complimentary pass…';
  try{
   const {ok,data}=await call('POST',{action,expectedMemberId:memberId,termsVersion:terms,confirmed:true},current.signal);
   if(seq!==generation||!visible())return;
   reset('Checking your pass…');
   if(ok){render(data);}else{await check();}
  }catch{if(seq===generation){reset('We could not confirm the result. Check your pass before trying again.');retry.hidden=false;}}
  finally{clearTimeout(timeout);busy=false;}
 }
 start.addEventListener('submit',e=>act(e,'start'));end.addEventListener('submit',e=>act(e,'end'));retry.addEventListener('click',check);
 window.addEventListener('pagehide',()=>reset('Private pass status hidden.'));
 window.addEventListener('pageshow',e=>{if(e.persisted)check();});
 document.addEventListener('visibilitychange',()=>document.hidden?reset('Private pass status hidden.'):check());
 window.addEventListener('offline',()=>reset('Reconnect to check your pass securely.'));window.addEventListener('online',check);
 check();
})();
