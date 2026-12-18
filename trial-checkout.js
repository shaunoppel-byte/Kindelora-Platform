// Legacy status/cancellation only. New trials never create a PayFast mandate.
'use strict';
(()=>{
 const by=id=>document.getElementById(id),input=by('reference'),result=by('result'),inspect=by('inspect'),cancel=by('cancel');
 const valid=s=>typeof s==='string'&&/^kin_live_trial_[a-f0-9]{48}$/.test(s);
 const opts={credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},redirect:'error'};
 let confirmedRef=null,busy=false;
 function reset(){confirmedRef=null;cancel.hidden=true;}
 function update(){inspect.disabled=busy;cancel.disabled=busy;input.disabled=busy;}
 async function read(){
  reset();const ref=input.value.trim();if(ref&&!valid(ref)){result.textContent='Please enter a valid previous trial reference.';return;}
  const r=await fetch('/api/member/trial-live-status'+(ref?'?reference='+encodeURIComponent(ref):''),{...opts,signal:AbortSignal.timeout(15000)}),d=await r.json();
  if(r.status===401){result.textContent='Sign in first to check your previous trial.';return;}
  if(!r.ok||d.ok!==true||typeof d.found!=='boolean')throw Error('unavailable');
  if(!d.found){result.textContent='No previous PayFast trial arrangement was found for your account.';return;}
  if(!valid(d.reference)||(ref&&d.reference!==ref))throw Error('invalid_reference');
  input.value=d.reference;confirmedRef=d.reference;cancel.hidden=d.canCancel!==true;
  const states={trial_active:'Your previous trial is active.',paid_membership:'Your paid membership is active. Manage your paid subscription from your account.',cancellation_pending:'Your cancellation request is recorded; PayFast confirmation is still pending.',cancelled:'PayFast has confirmed cancellation of the previous trial.',awaiting_setup:'The previous arrangement is awaiting confirmation from PayFast.',trial_not_active:'Your previous trial is not active.'};
  result.textContent=states[d.state]||'Your previous trial status is being verified.';
 }
 async function run(fn){if(busy)return;busy=true;update();try{await fn();}catch{reset();result.textContent='We could not confirm the status. Please check again or contact us.';}finally{busy=false;update();}}
 input.addEventListener('input',()=>{reset();result.textContent='';});
 inspect.addEventListener('click',()=>run(read));
 cancel.addEventListener('click',()=>run(async()=>{
  if(!valid(confirmedRef)||confirmedRef!==input.value||!window.confirm('Request cancellation of this previous trial arrangement?'))return;
  const ref=confirmedRef;reset();
  const r=await fetch('/api/member/trial-live-cancel',{...opts,method:'POST',signal:AbortSignal.timeout(45000),headers:{...opts.headers,'Content-Type':'application/json'},body:JSON.stringify({reference:ref,explicit:true})}),d=await r.json();
  if(!r.ok||d.ok!==true)throw Error('unconfirmed');
  await read();
 }));
 const ref=new URLSearchParams(location.search).get('reference');
 if(location.hash)history.replaceState(null,'',location.pathname+location.search);
 if(valid(ref)){input.value=ref;run(read);}
 window.addEventListener('pagehide',reset);window.addEventListener('pageshow',e=>{if(e.persisted){reset();result.textContent='';}});
})();
