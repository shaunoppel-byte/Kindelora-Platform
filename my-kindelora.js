(()=>{
 'use strict';
 const by=id=>document.getElementById(id),status=by('session-status'),content=by('profile-content'),input=by('preferred-name'),save=by('save-name'),feedback=by('name-status');
 let generation=0,active=false,loading=false,pending=false;
 const visible=()=>!document.hidden&&navigator.onLine!==false;
 const current=seq=>active&&seq===generation&&visible();
 function clear(message){
  generation++;active=false;content.hidden=true;input.value='';input.disabled=true;save.disabled=true;save.textContent='Save my name';
  feedback.textContent='';feedback.dataset.state='';status.textContent=message;
 }
 const req=async(url,options={})=>{
  const r=await fetch(url,{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{})},...options});
  let data={};try{data=await r.json()}catch{}return {code:r.status,data};
 };
 async function init(){
  if(!visible())return;
  if(loading){pending=true;return;}
  clear('Checking your secure membership…');const seq=generation;loading=true;
  try{
   const s=await req('/api/member/me');if(seq!==generation||!visible())return;
   if(s.code===401){status.textContent='Your session has ended. Please sign in again.';location.replace('/plus-account.html#login');return;}
   if(s.code!==200||s.data.authenticated!==true){status.textContent='We could not verify your session. Please try again later.';return;}
   const p=await req('/api/member/preferences');if(seq!==generation||!visible())return;
   if(p.code===401||p.code===403){clear('Your session could not be verified. Please sign in again.');return;}
   if(p.code!==200||!(p.data.preferred_name===null||typeof p.data.preferred_name==='string')){
    content.hidden=false;status.textContent='Welcome. This is your private space.';feedback.dataset.state='error';feedback.textContent='Name saving is temporarily unavailable. Your account remains secure.';return;
   }
   active=true;input.disabled=false;save.disabled=false;input.value=p.data.preferred_name||'';content.hidden=false;
   status.textContent=input.value?'Welcome home, '+input.value+'.':'Welcome. This is your private space.';
  }catch{if(seq===generation)clear('We could not connect securely. Please refresh and try again.');}
  finally{loading=false;if(pending){pending=false;void init();}}
 }
 by('name-form').addEventListener('submit',async e=>{
  e.preventDefault();const seq=generation;if(!current(seq)||save.disabled)return;
  const preferred_name=input.value.trim().replace(/\s+/g,' ');
  if(!preferred_name||preferred_name.length>40||/[<>\x00-\x1f\x7f]/.test(preferred_name)){feedback.dataset.state='error';feedback.textContent='Please enter a valid name of up to 40 characters.';return;}
  save.disabled=true;save.textContent='Saving…';feedback.dataset.state='';feedback.textContent='Saving your preference…';
  try{
   const r=await req('/api/member/preferences',{method:'PUT',body:JSON.stringify({preferred_name})});if(!current(seq))return;
   if(r.code===401||r.code===403){clear('Your session could not be verified. Please sign in again.');return;}
   if(r.code===200&&r.data.preferred_name===preferred_name){
    input.value=preferred_name;feedback.dataset.state='success';feedback.textContent='✓ Name saved successfully. Your welcome and farewell will use '+preferred_name+'.';status.textContent='Welcome home, '+preferred_name+'.';
   }else if(r.code>=500||r.code===200){clear('We could not verify the save result. Refresh to check your saved name before retrying.');}
   else{feedback.dataset.state='error';feedback.textContent='We could not save your name. Please try again.';}
  }catch{if(current(seq))clear('We could not verify the save result. Refresh to check your saved name before retrying.');}
  finally{if(current(seq)){save.disabled=false;save.textContent='Save my name';}}
 });
 window.addEventListener('pagehide',()=>clear('Private profile hidden.'));
 window.addEventListener('pageshow',e=>{if(e.persisted)void init();});
 document.addEventListener('visibilitychange',()=>document.hidden?clear('Private profile hidden.'):void init());
 window.addEventListener('offline',()=>clear('You are offline. Your private profile is hidden.'));
 window.addEventListener('online',init);init();
})();
