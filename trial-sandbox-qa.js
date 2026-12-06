'use strict';
(()=>{
 const by=id=>document.getElementById(id),status=by('status'),qa=by('qa'),consent=by('consent'),start=by('start'),handoff=by('handoff'),result=by('result'),plan=by('plan'),reference=by('reference'),quote=by('quote');
 const choices=[...document.querySelectorAll('input[name="plan-choice"]')],steps=['plan','review','verify'];
 const endpoint='/api/member/trial-sandbox',options={credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}};
 const validRef=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(s);
 const money=n=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(n/100);
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 let offer=null,busy=false,noticeAccepted=false,noticeDelivered=false,expiryTimer=null,handedOff=false,flowBlocked=false,receiptProof=null,receiptReference=null;
 const progress=key=>{const index=steps.indexOf(key);for(const [i,name] of steps.entries()){const el=by('step-'+name);if(i===index)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');el.dataset.done=String(i<index&&key!=='verify');}};
 const showVerification=(focus=false)=>{by('verification-panel').hidden=false;by('recovery-toggle').setAttribute('aria-expanded','true');if(focus){progress('verify');by('verify-heading').focus();}};
 const fresh=()=>offer&&Date.now()<offer.expiresAtMs;
 const update=()=>{start.disabled=busy||!fresh()||!consent.checked||handedOff||flowBlocked;quote.disabled=busy||handedOff||flowBlocked;choices.forEach(input=>input.disabled=busy||handedOff||flowBlocked);consent.disabled=busy;by('inspect').disabled=busy;by('cancel').disabled=busy;};
 const call=async body=>{
  const r=await fetch(endpoint,{...options,method:'POST',signal:AbortSignal.timeout(15000),headers:{...options.headers,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const d=await r.json();if(!r.ok||d.ok!==true||d.environment!=='sandbox'||d.grantEntitlement!==false){
   const safe=['notice_lookup_permission_denied','notice_lookup_rate_limited','notice_lookup_unavailable','notice_receipt_mismatch','notice_limit_or_already_reserved','notice_send_unconfirmed','notice_not_confirmed','receipt_confirmation_invalid','notice_timing_invalid'];
   throw Error(safe.includes(d?.reason)?d.reason:'operation_unavailable');
  }return d;
 };
 const run=async(fn,onError)=>{if(busy)return;busy=true;update();qa.setAttribute('aria-busy','true');try{await fn();}catch(error){if(onError)onError(error);else status.textContent='Unable to confirm this operation. No live charge or membership change. Recover the existing test before retrying.';}finally{busy=false;qa.removeAttribute('aria-busy');update();}};
 const syncSummary=()=>{by('summary-plan').textContent=plan.value==='monthly'?'Monthly':'Annual';by('summary-price').textContent=plan.value==='monthly'?'$8.99 USD':'$89.99 USD';by('summary-recurring').textContent='Awaiting quote';by('summary-date').textContent='Awaiting quote';};
 const clear=()=>{clearTimeout(expiryTimer);offer=null;noticeAccepted=false;noticeDelivered=false;handedOff=false;flowBlocked=false;by('notice-status').textContent='';by('new-test').hidden=true;result.textContent='';by('verification-panel').hidden=true;by('recovery-toggle').setAttribute('aria-expanded','false');consent.checked=false;by('consent-panel').hidden=true;handoff.replaceChildren();by('payment-panel').hidden=true;quote.hidden=true;syncSummary();progress('plan');update();};
 function showOffer(o){
  if(!o||!['monthly','annual'].includes(o.plan)||!validRef(o.quoteRef)||!validRef(o.reference)||o.currency!=='ZAR'||o.initialMinor!==0||!Number.isSafeInteger(o.recurringMinor)||o.recurringMinor<500||o.trialDays!==7||typeof o.termsVersion!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(o.billingDate)||!Number.isSafeInteger(o.expiresAtMs)||o.expiresAtMs<=Date.now()||o.expiresAtMs-Date.now()>600000)throw Error('invalid_quote');
  plan.value=o.plan;choices.forEach(input=>input.checked=input.value===o.plan);syncSummary();
  offer=o;reference.value=o.reference;by('summary-recurring').textContent=money(o.recurringMinor);by('summary-date').textContent=o.billingDate;
  by('terms').textContent='Today: '+money(0)+'. After seven full days, '+money(o.recurringMinor)+' per '+(o.plan==='monthly'?'month':'year')+' on or after '+o.billingDate+' (South African date). Test only. Quote valid until '+new Date(o.expiresAtMs).toLocaleTimeString()+'.';
  by('consent-panel').hidden=false;by('quote-status').textContent='Your secure quote is ready.';quote.hidden=true;progress('review');
  status.textContent='Review your exact terms and continue to PayFast.';
  clearTimeout(expiryTimer);expiryTimer=setTimeout(()=>{if(offer!==o||handedOff)return;consent.checked=false;by('quote-status').textContent='Your quote has expired. Refresh to review a new quote.';quote.hidden=false;update();},Math.max(0,o.expiresAtMs-Date.now()));
 }
 async function generate(){receiptProof=null;receiptReference=null;clear();reference.value='';by('quote-status').textContent='Preparing your secure quote…';const selected=plan.value,d=await call({action:'quote',plan:selected});if(d.offer?.plan!==selected)throw Error('plan_mismatch');showOffer(d.offer);}
 const quoteError=()=>{by('quote-status').textContent='Your quote could not be prepared. Please refresh the secure quote.';quote.hidden=false;status.textContent='No payment has been initiated.';};
 choices.forEach(input=>input.addEventListener('change',()=>{if(!input.checked||busy||handedOff||flowBlocked)return;plan.value=input.value;run(generate,quoteError);}));
 quote.addEventListener('click',()=>run(generate,quoteError));consent.addEventListener('change',update);
 by('recovery-toggle').addEventListener('click',()=>{if(by('verification-panel').hidden)showVerification();else{by('verification-panel').hidden=true;by('recovery-toggle').setAttribute('aria-expanded','false');}});
 function renderStatus(d){
  progress('verify');by('new-test').hidden=!d.cancelled;result.textContent='Provider callback observed: '+(d.providerObserved?'yes':'pending')+'. Billing schedule verified: '+(d.scheduleVerified?'yes':'not verified')+'. Cancellation: '+(d.cancelled?'provider confirmed':d.cancellationPending?'pending provider confirmation':'not confirmed')+'. No production access or revenue.';
  status.textContent=d.cancelled?'Sandbox cancellation confirmed by provider.':d.scheduleVerified?'Test billing schedule verified. Cancel the test subscription when finished.':'Awaiting verified provider evidence. No successful setup is assumed.';
 }
 async function inspect(action,ref=reference.value.trim()){
  if(!validRef(ref))throw Error('invalid_reference');
  if(action==='cancel'){handoff.replaceChildren();by('payment-panel').hidden=true;}
  const d=await call({action,reference:ref});if(d.reference!==ref)throw Error('reference_mismatch');renderStatus(d);
  return d;
 }
 async function autoInspect(ref){
  showVerification(true);result.textContent='Checking PayFast confirmation…';
  for(let i=0;i<3;i++){const d=await inspect('status',ref);if(d.scheduleVerified||d.cancelled||d.cancellationPending)return;if(i<2)await sleep(2500);}
  result.textContent+=' You can check again or request cancellation.';
 }
 by('inspect').addEventListener('click',()=>run(()=>inspect('status')));by('cancel').addEventListener('click',()=>run(()=>inspect('cancel')));
 async function resume(ref){
  clear();reference.value=ref;const d=await call({action:'resume',reference:ref});
  if(d.stage==='review'&&d.offer?.reference===ref){showOffer(d.offer);status.textContent='Your existing quote has been restored. Confirm the terms to continue securely.';if(receiptProof&&receiptReference===ref)by('notice-status').textContent='Agreement received through your secure email link. Confirm the terms to continue.';return;}
  if(d.reference!==ref)throw Error('reference_mismatch');
  if(d.stage==='verification'){handedOff=true;reference.value=ref;by('quote-status').textContent='Existing test found. Verify or cancel before starting another test.';await autoInspect(ref);return;}
  if(d.stage==='expired'){reference.value=ref;by('quote-status').textContent='This quote has expired. Refresh to review a new quote.';quote.hidden=false;return;}
  throw Error('resume_unavailable');
 }
 start.addEventListener('click',()=>run(async()=>{
  if(!fresh()||!consent.checked||handedOff||flowBlocked)throw Error('consent_required');
  const selected=offer,terms={quoteRef:selected.quoteRef,explicit:true,termsVersion:selected.termsVersion};
  by('notice-status').textContent='Sending and securely verifying your agreement…';
  // Repeating the notice action is idempotent on the server. Never send
  // a new quote or retry a potentially issued handoff automatically.
  if(receiptProof&&receiptReference===selected.reference&&!noticeDelivered){const n=await call({action:'confirm-receipt',...terms,proof:receiptProof});noticeAccepted=n.noticeAccepted===true;noticeDelivered=n.noticeDelivered===true;receiptProof=null;receiptReference=null;}
  if(!noticeAccepted){const n=await call({action:'notice',...terms});noticeAccepted=n.noticeAccepted===true;noticeDelivered=n.noticeDelivered===true;}
  if(!noticeAccepted)throw Error('notice_unconfirmed');
  for(let i=0;!noticeDelivered&&i<5;i++){
   if(!fresh())throw Error('expired');
   if(i>0)await sleep(2500);
   if(!fresh())throw Error('expired');
   const n=await call({action:'verify-notice',...terms});noticeDelivered=n.noticeDelivered===true;
  }
  if(!noticeDelivered){by('notice-status').textContent='Your agreement is on its way. Continue again to check delivery, or open the secure link in your agreement email. No duplicate email will be sent.';return;}
  if(!fresh()||!consent.checked)throw Error('expired');
  by('notice-status').textContent='Agreement delivery confirmed. Opening secure PayFast…';
  // An ambiguous start response must not be automatically repeated.
  flowBlocked=true;
  const d=await call({action:'start',...terms}),r=d.redirect;
  if(d.reference!==selected.reference||r?.action!=='https://sandbox.payfast.co.za/eng/process'||r.method!=='POST'||!r.fields||r.fields.amount!=='0.00'||r.fields.m_payment_id!==selected.reference||r.fields.recurring_amount!==(selected.recurringMinor/100).toFixed(2)||r.fields.billing_date!==selected.billingDate||r.fields.frequency!==(selected.plan==='monthly'?'3':'6')||r.fields.subscription_type!=='1'||r.fields.cycles!=='0')throw Error('invalid_handoff');
  const allowed=['merchant_id','merchant_key','return_url','cancel_url','notify_url','m_payment_id','amount','item_name','subscription_type','billing_date','recurring_amount','frequency','cycles','signature'];
  if(Object.keys(r.fields).length!==allowed.length||allowed.some(k=>typeof r.fields[k]!=='string'||!r.fields[k]))throw Error('invalid_fields');
  if(Date.now()>=selected.expiresAtMs)throw Error('expired_handoff');
  const form=document.createElement('form');form.method='POST';form.action=r.action;for(const k of allowed){const input=document.createElement('input');input.type='hidden';input.name=k;input.value=r.fields[k];form.append(input);}
  const button=document.createElement('button');button.type='submit';button.className='primary';button.textContent='Open secure PayFast sandbox';form.append(button);handoff.replaceChildren(form);
  handedOff=true;clearTimeout(expiryTimer);by('consent-panel').hidden=true;by('payment-panel').hidden=false;showVerification();status.textContent='Opening PayFast sandbox. If the screen does not open, recover this test instead of starting another.';
  // Native same-window form submission. No customer card data passes through this page.
  // Submit exactly once; prevent a second authorisation on a returned/cached page.
  let submitted=false;form.addEventListener('submit',event=>{if(submitted||Date.now()>=selected.expiresAtMs){event.preventDefault();return;}submitted=true;button.disabled=true;});
  expiryTimer=setTimeout(()=>{if(form.isConnected){handoff.replaceChildren();by('payment-panel').hidden=true;status.textContent='The handover has expired. Recover this test before retrying.';}},Math.max(0,selected.expiresAtMs-Date.now()));
  form.requestSubmit(button);
 },error=>{
  if(flowBlocked){showVerification(true);by('notice-status').textContent='The handover could not be confirmed. Recover the existing test before any retry.';status.textContent='Handover not confirmed. No new handover will be issued from this page.';}
  else{const reason=error?.message;by('notice-status').textContent=reason==='notice_limit_or_already_reserved'?'The private test email limit has been reached. Use an unexpired agreement link, or try again when the test quota resets.':reason==='receipt_confirmation_invalid'?'This receipt link is not valid for the selected offer. Use the most recent agreement email.':reason==='notice_lookup_permission_denied'||reason==='notice_lookup_unavailable'||reason==='notice_receipt_mismatch'?'Your email was accepted, but automatic delivery verification is unavailable. Open Resume or manage your test in the latest agreement email, then continue securely.':'Unable to confirm agreement delivery. Continue again to retry safely, or open the latest agreement email. No real payment has been initiated.';if(!fresh())quote.hidden=false;}
 }));
 fetch(endpoint,{...options,signal:AbortSignal.timeout(15000)}).then(async r=>{const d=await r.json();if(!r.ok||d.ok!==true||d.environment!=='sandbox'||d.hostedQaAvailable!==true||d.customerTrialLive!==false)throw Error();qa.hidden=false;status.textContent='Private sandbox ready. No real payment.';const saved=new URLSearchParams(location.search).get('reference');if(validRef(saved)){const proof=new URLSearchParams(location.hash.slice(1)).get('receipt');if(/^[a-f0-9]{64}$/.test(proof||'')){receiptProof=proof;receiptReference=saved;history.replaceState(null,'',location.pathname+location.search);}reference.value=saved;await run(()=>resume(saved),()=>{showVerification(true);by('quote-status').textContent='Could not recover this test. Check its status before trying again.';flowBlocked=true;});}else await run(generate,quoteError);}).catch(()=>{status.textContent='Private sandbox QA is unavailable or not authorised.';});
})();
