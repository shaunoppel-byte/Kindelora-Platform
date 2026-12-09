'use strict';
(()=>{
 const by=id=>document.getElementById(id),panel=by('trial-owner-preview');
 if(!panel)return;
 const endpoint='/api/member/trial-quote';
 const options={credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}};
 fetch(endpoint+'?capability=1',options).then(async r=>{if(!r.ok)return;const d=await r.json();if(d.ok!==true||d.previewOnly!==true||d.trialCheckoutReady!==false)return;
 panel.innerHTML="<div class=\"eyebrow\">Membership planning</div><h2 id=\"trial-preview-heading\">Your membership. Your choice.</h2><p>Compare proposed membership options for planning purposes only. This estimate does not activate a trial.</p><div class=\"plans\"><div class=\"plan\"><strong>7 days FREE</strong><span>Secure card authorisation required when launched.</span><p class=\"tiny\" id=\"trial-preview-trial\">Review estimated recurring amount.</p></div><div class=\"plan\"><strong>Subscribe now</strong><span>Existing immediate subscription.</span><p class=\"tiny\" id=\"trial-preview-immediate\">Review estimated initial and recurring amount.</p></div></div><button id=\"trial-preview-review\" class=\"primary\" type=\"button\">Preview selected plan</button><p class=\"tiny\" id=\"trial-preview-status\" role=\"status\" aria-live=\"polite\">Estimates only. No payment or membership change.</p>";
 const button=by('trial-preview-review');if(!button)return;
 const status=by('trial-preview-status'),trial=by('trial-preview-trial'),immediate=by('trial-preview-immediate');
 let generation=0,expiryTimer;
 const plan=()=>by('annual')?.getAttribute('aria-pressed')==='true'?'annual':'monthly';
 const money=n=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(n/100);
 const clear=()=>{generation++;clearTimeout(expiryTimer);button.disabled=false;trial.textContent='Review estimated recurring amount.';immediate.textContent='Review estimated initial and recurring amount.';status.textContent='Estimates only. No payment or membership change.';};
 for(const id of ['monthly','annual'])by(id)?.addEventListener('click',clear);
 panel.hidden=false;panel.style.removeProperty('display');
 button.addEventListener('click',async()=>{
  const selected=plan(),ticket=++generation;clearTimeout(expiryTimer);button.disabled=true;trial.textContent=immediate.textContent='Checking verified price…';status.textContent='Requesting a non-binding estimate.';
  try{
   const r=await fetch(endpoint+'?'+new URLSearchParams({plan:selected}),options),d=await r.json(),a=d.immediate,t=d.trial;
   if(ticket!==generation||selected!==plan())return;
   const now=Date.now(),expected=selected==='monthly'?899:8999,freq=selected==='monthly'?'3':'6';
   if(!r.ok||d.ok!==true||d.previewOnly!==true||d.authorizesPayment!==false||d.trialCheckoutReady!==false||d.plan!==selected||d.currency!=='ZAR'||d.usdMinor!==expected||!Number.isSafeInteger(a?.initialMinor)||a.initialMinor<500||a.initialMinor!==a.recurringMinor||a.frequency!==freq||t?.initialMinor!==0||t.recurringMinor!==a.initialMinor||t.frequency!==freq||t.trialDays!==7||t.billingDate!==null||!Number.isSafeInteger(d.expiresAtMs)||d.expiresAtMs<=now||d.expiresAtMs-now>600000)throw Error('invalid_quote');
   const interval=selected==='monthly'?'month':'year';
   trial.textContent=money(0)+' initial fee; estimated '+money(t.recurringMinor)+' per '+interval+' after trial.';
   immediate.textContent='Estimated '+money(a.initialMinor)+' today, then '+money(a.recurringMinor)+' per '+interval+'.';
   status.textContent='Non-binding estimate only. Trial billing date, consent, reminders and cancellation are not yet enabled. No payment or membership change.';
   expiryTimer=setTimeout(()=>{if(ticket===generation){clear();status.textContent='Estimate expired. Review the selected plan again.';}},d.expiresAtMs-now);
  }catch{if(ticket===generation){trial.textContent=immediate.textContent='Estimate unavailable.';status.textContent='Unable to verify an estimate. No payment or membership change.';}}
  finally{if(ticket===generation)button.disabled=false;}
 });
 window.addEventListener('pagehide',clear);
 }).catch(()=>{});
})();
