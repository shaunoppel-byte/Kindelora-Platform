'use strict';
(()=>{
 const by=id=>document.getElementById(id),status=by('status'),qa=by('qa'),consent=by('consent'),start=by('start'),handoff=by('handoff'),result=by('result'),plan=by('plan'),reference=by('reference');
 let offer=null,busy=false,noticeAccepted=false,noticeDelivered=false;
 const choices=[...document.querySelectorAll('input[name="plan-choice"]')],steps=['plan','review','payment','verify'];
 const progress=key=>{const index=steps.indexOf(key);for(const [i,name] of steps.entries()){const el=by('step-'+name);if(i===index)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');el.dataset.done=String(i<index&&key!=='verify');}};
 const showVerification=(focus=false)=>{by('verification-panel').hidden=false;by('recovery-toggle').setAttribute('aria-expanded','true');if(focus){progress('verify');by('verify-heading').focus();}};
 const syncSummary=()=>{by('summary-plan').textContent=plan.value==='monthly'?'Monthly':'Annual';by('summary-price').textContent=plan.value==='monthly'?'$8.99 USD':'$89.99 USD';by('summary-recurring').textContent='Awaiting quote';by('summary-date').textContent='Awaiting quote';};
 choices.forEach(input=>input.addEventListener('change',()=>{if(!input.checked||busy)return;plan.value=input.value;plan.dispatchEvent(new Event('change'));}));
 by('recovery-toggle').addEventListener('click',()=>{if(by('verification-panel').hidden)showVerification();else{by('verification-panel').hidden=true;by('recovery-toggle').setAttribute('aria-expanded','false');}});
 const validRef=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(s);
 const endpoint='/api/member/trial-sandbox',options={credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}};
 const money=n=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(n/100);
 const update=()=>{const blocked=busy||!offer||!consent.checked||Date.now()>=offer.expiresAtMs;start.disabled=blocked||!noticeDelivered;by('send-notice').disabled=blocked||noticeAccepted;by('verify-notice').disabled=blocked||!noticeAccepted||noticeDelivered;};
 const call=async body=>{
  const r=await fetch(endpoint,{...options,method:'POST',headers:{...options.headers,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const d=await r.json();if(!r.ok||d.ok!==true||d.environment!=='sandbox'||d.grantEntitlement!==false)throw Error('operation_unavailable');return d;
 };
 const run=async fn=>{if(busy)return;busy=true;choices.forEach(input=>input.disabled=true);update();for(const id of ['quote','inspect','cancel'])by(id).disabled=true;try{await fn();}catch{status.textContent='Sandbox operation unavailable. No live payment or membership change. Verify configuration and inspect any existing reference before retrying.';}finally{busy=false;choices.forEach(input=>input.disabled=false);update();for(const id of ['quote','inspect','cancel'])by(id).disabled=false;}};
 fetch(endpoint,options).then(async r=>{const d=await r.json();if(!r.ok||d.ok!==true||d.environment!=='sandbox'||d.hostedQaAvailable!==true||d.customerTrialLive!==false)throw Error();qa.hidden=false;status.textContent='Owner sandbox enabled. Customer trials remain unavailable.';const saved=new URLSearchParams(location.search).get('reference');if(validRef(saved)){reference.value=saved;showVerification(true);result.textContent='Payment return is not proof of success. Verify provider status.';}}).catch(()=>{status.textContent='Private sandbox QA is unavailable or not authorised.';});
 const clear=()=>{offer=null;noticeAccepted=false;noticeDelivered=false;by('notice-status').textContent='';consent.checked=false;by('consent-panel').hidden=true;handoff.replaceChildren();by('payment-panel').hidden=true;syncSummary();progress('plan');update();};
 plan.addEventListener('change',clear);consent.addEventListener('change',update);
 by('quote').addEventListener('click',()=>run(async()=>{
  clear();const selected=plan.value,d=await call({action:'quote',plan:selected}),o=d.offer;
  if(plan.value!==selected||!o||o.plan!==selected||!validRef(o.quoteRef)||!validRef(o.reference)||o.currency!=='ZAR'||o.initialMinor!==0||!Number.isSafeInteger(o.recurringMinor)||o.recurringMinor<500||o.trialDays!==7||typeof o.termsVersion!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(o.billingDate)||!Number.isSafeInteger(o.expiresAtMs)||o.expiresAtMs<=Date.now()||o.expiresAtMs-Date.now()>600000)throw Error();
  offer=o;reference.value=o.reference;by('terms').textContent='Test fee today: '+money(0)+'. After seven full days, estimated recurring '+money(o.recurringMinor)+' per '+(selected==='monthly'?'month':'year')+' on or after '+o.billingDate+' (South African date). Test only, no real billing. Offer expires '+new Date(o.expiresAtMs).toLocaleTimeString()+'.';
  by('consent-panel').hidden=false;by('summary-recurring').textContent=money(o.recurringMinor);by('summary-date').textContent=o.billingDate;progress('review');by('terms-heading').focus();status.textContent='Review and explicitly accept the exact sandbox terms.';setTimeout(update,Math.max(0,o.expiresAtMs-Date.now()));
 }));
 const notice=action=>run(async()=>{if(!offer||!consent.checked||Date.now()>=offer.expiresAtMs)throw Error();const selected=offer;const d=await call({action,quoteRef:selected.quoteRef,explicit:true,termsVersion:selected.termsVersion});if(offer!==selected)return;noticeAccepted=d.noticeAccepted===true;noticeDelivered=d.noticeDelivered===true;by('notice-status').textContent=noticeDelivered?'Provider verified delivery. Sandbox handover available.':noticeAccepted?'Email accepted by provider. Verify delivery before continuing.':'Delivery is not confirmed. No handover available.';});
 by('send-notice').addEventListener('click',()=>notice('notice'));by('verify-notice').addEventListener('click',()=>notice('verify-notice'));
 start.addEventListener('click',()=>run(async()=>{
  if(!offer||!consent.checked||!noticeDelivered||Date.now()>=offer.expiresAtMs)throw Error();const selected=offer;
  const d=await call({action:'start',quoteRef:selected.quoteRef,explicit:true,termsVersion:selected.termsVersion}),r=d.redirect;
  if(d.reference!==selected.reference||r?.action!=='https://sandbox.payfast.co.za/eng/process'||r.method!=='POST'||!r.fields||r.fields.amount!=='0.00'||r.fields.m_payment_id!==selected.reference||r.fields.recurring_amount!==(selected.recurringMinor/100).toFixed(2)||r.fields.billing_date!==selected.billingDate||r.fields.frequency!==(selected.plan==='monthly'?'3':'6')||r.fields.subscription_type!=='1'||r.fields.cycles!=='0')throw Error();
  const allowed=['merchant_id','merchant_key','return_url','cancel_url','notify_url','m_payment_id','amount','item_name','subscription_type','billing_date','recurring_amount','frequency','cycles','signature'];
  if(Object.keys(r.fields).length!==allowed.length||allowed.some(k=>typeof r.fields[k]!=='string'||!r.fields[k]))throw Error();
  const form=document.createElement('form');form.method='POST';form.action=r.action;for(const k of allowed){const input=document.createElement('input');input.type='hidden';input.name=k;input.value=r.fields[k];form.append(input);}
  const button=document.createElement('button');button.type='submit';button.className='primary';button.textContent='Open PayFast SANDBOX checkout';form.append(button);handoff.replaceChildren(form);by('payment-panel').hidden=false;showVerification();progress('payment');by('payment-heading').focus();form.addEventListener('submit',event=>{if(Date.now()>=selected.expiresAtMs){event.preventDefault();handoff.replaceChildren();by('payment-panel').hidden=true;showVerification();status.textContent='Sandbox handover expired. Inspect the reference before generating another offer.';return;}button.disabled=true;});setTimeout(()=>{if(form.isConnected){handoff.replaceChildren();status.textContent='Sandbox handover expired. Inspect the reference before generating another offer.';}},Math.max(0,selected.expiresAtMs-Date.now()));
  offer=null;consent.checked=false;by('consent-panel').hidden=true;status.textContent='Sandbox handover prepared. Complete using the provider test card only.';
 }));
 const inspect=action=>run(async()=>{const r=reference.value.trim();if(!validRef(r))throw Error();if(action==='cancel'){handoff.replaceChildren();by('payment-panel').hidden=true;}const d=await call({action,reference:r});if(d.reference!==r)throw Error();
 progress('verify');result.textContent='Provider callback observed: '+(d.providerObserved?'yes':'no')+'. Provider billing schedule verified: '+(d.scheduleVerified?'yes':'not verified')+'. Cancellation: '+(d.cancelled?'provider confirmed':d.cancellationPending?'pending provider confirmation':'not confirmed')+'. No production access or revenue.';
 status.textContent=d.cancelled?'Sandbox cancellation confirmed by provider.':'Sandbox evidence checked. Do not treat a return or local request as a successful cancellation.';
 });
 by('inspect').addEventListener('click',()=>inspect('status'));by('cancel').addEventListener('click',()=>inspect('cancel'));
})();
