'use strict';
(()=>{
 const by=id=>document.getElementById(id),qa=by('qa'),status=by('status'),consent=by('consent'),start=by('start'),plan=by('plan'),reference=by('reference'),result=by('result'),handoff=by('handoff');
 const choices=[...document.querySelectorAll('input[name="plan-choice"]')],steps=['plan','review','verify'];
 const endpoint='/api/member/trial-live-checkout',headers={Accept:'application/json'},options={credentials:'same-origin',cache:'no-store',headers};
 const validRef=s=>typeof s==='string'&&/^kin_live_trial_[a-f0-9]{48}$/.test(s);
 const validQuote=s=>typeof s==='string'&&/^live_trial_fx_[a-f0-9]{48}$/.test(s);
 const money=n=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(n/100);
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 let offer=null,busy=false,blocked=false,noticeAccepted=false,noticeDelivered=false,expiryTimer=null,receiptProof=null,receiptReference=null;
 const fresh=()=>offer&&Date.now()<offer.expiresAtMs;
 const update=()=>{start.disabled=busy||blocked||!fresh()||!consent.checked;by('quote').disabled=busy||blocked;consent.disabled=busy||blocked;choices.forEach(x=>x.disabled=busy||blocked);by('inspect').disabled=busy;by('cancel').disabled=busy;};
 const progress=key=>{const index=steps.indexOf(key);for(const [i,name] of steps.entries()){const el=by('step-'+name);if(i===index)el.setAttribute('aria-current','step');else el.removeAttribute('aria-current');el.dataset.done=String(i<index);}};
 const showVerification=(focus=false)=>{by('verification-panel').hidden=false;by('recovery-toggle').setAttribute('aria-expanded','true');if(focus){progress('verify');by('verify-heading').focus();}};
 const failMessage=e=>({trial_not_eligible:'This trial is not available for your account. Manage any existing subscription from your account.',notice_limit_or_reserved:'Your agreement email limit has been reached. Use the latest unexpired agreement link or contact us.',notice_lookup_unavailable:'Your email was accepted, but automatic delivery verification is unavailable. Open Resume or manage your trial in the latest agreement email, then continue securely.',receipt_confirmation_invalid:'This receipt link is not valid for your selected offer. Use the latest agreement email.',quote_expired_or_changed:'Your quote has expired. Refresh your quote to review the latest terms.'}[e?.message]||'We could not confirm this step. Please check your agreement or membership status before retrying.');
 const call=async body=>{
  const r=await fetch(endpoint,{...options,method:'POST',signal:AbortSignal.timeout(20000),headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const d=await r.json();if(!r.ok||d.ok!==true||d.environment!=='live'||d.grantEntitlement!==false)throw Error(typeof d.reason==='string'?d.reason:'operation_unavailable');return d;
 };
 const run=async(fn,onError)=>{if(busy)return;busy=true;update();qa.setAttribute('aria-busy','true');try{await fn();}catch(e){if(onError)onError(e);else status.textContent=failMessage(e);}finally{busy=false;qa.removeAttribute('aria-busy');update();}};
 function summary(p,amount,date){by('summary-plan').textContent=p==='annual'?'Annual':'Monthly';by('summary-price').textContent=p==='annual'?'$89.99 USD':'$8.99 USD';by('summary-recurring').textContent=Number.isSafeInteger(amount)?money(amount):'Awaiting quote';by('summary-date').textContent=date||'Awaiting quote';}
 function resetQuote(){clearTimeout(expiryTimer);offer=null;noticeAccepted=false;noticeDelivered=false;consent.checked=false;by('consent-panel').hidden=true;by('quote').hidden=true;by('notice-status').textContent='';by('quote-status').textContent='Preparing your secure quote…';summary(plan.value);progress('plan');}
 function showOffer(o){
  if(!o||!['monthly','annual'].includes(o.plan)||!validQuote(o.quoteRef)||!validRef(o.reference)||o.currency!=='ZAR'||o.initialMinor!==0||o.usdMinor!==(o.plan==='monthly'?899:8999)||!Number.isSafeInteger(o.recurringMinor)||o.recurringMinor<500||o.trialDays!==7||o.termsVersion!=='oppel-trial-v1-2026-12-06'||!/^\d{4}-\d{2}-\d{2}$/.test(o.billingDate)||!Number.isSafeInteger(o.expiresAtMs)||o.expiresAtMs<=Date.now()||o.expiresAtMs-Date.now()>600000||!Number.isSafeInteger(o.earliestChargeMs)||o.earliestChargeMs<o.expiresAtMs+604800000)throw Error('invalid_quote');
  offer=o;plan.value=o.plan;choices.forEach(x=>x.checked=x.value===o.plan);reference.value=o.reference;summary(o.plan,o.recurringMinor,o.billingDate);
  by('terms').textContent='Today: '+money(0)+' initial subscription fee. Card authorisation is required. After seven full days of verified trial access, '+money(o.recurringMinor)+' per '+(o.plan==='monthly'?'month':'year')+' on or after '+o.billingDate+' (South African time). Trial access may end before billing. Cancel before billing to avoid charges.';
  by('consent-panel').hidden=false;by('quote-status').textContent='Your secure quote is ready.';by('quote').hidden=true;progress('review');status.textContent='Review your exact terms and continue to PayFast.';
  clearTimeout(expiryTimer);expiryTimer=setTimeout(()=>{if(offer!==o||blocked)return;consent.checked=false;by('quote-status').textContent='Your quote has expired. Refresh to review a new quote.';by('quote').hidden=false;update();},Math.max(0,o.expiresAtMs-Date.now()));
 }
 async function generate(){receiptProof=null;receiptReference=null;resetQuote();const selected=plan.value,d=await call({action:'quote',plan:selected});if(d.offer?.plan!==selected)throw Error('invalid_quote');showOffer(d.offer);}
 const quoteError=e=>{by('quote-status').textContent=failMessage(e);by('quote').hidden=false;};
 choices.forEach(x=>x.addEventListener('change',()=>{if(x.checked&&!blocked&&!busy){plan.value=x.value;run(generate,quoteError);}}));by('quote').addEventListener('click',()=>run(generate,quoteError));consent.addEventListener('change',update);
 async function readStatus(ref=null){
  const r=await fetch('/api/member/trial-live-status'+(ref?'?reference='+encodeURIComponent(ref):''),{...options,signal:AbortSignal.timeout(15000)}),d=await r.json();
  if(!r.ok||d.ok!==true||typeof d.found!=='boolean')throw Error('status_unavailable');
  if(d.found&&(!validRef(d.reference)||(ref&&d.reference!==ref)||!['monthly','annual'].includes(d.plan)||!Number.isSafeInteger(d.recurringMinor)||d.recurringMinor<500||!/^\d{4}-\d{2}-\d{2}$/.test(d.billingDate)))throw Error('status_unavailable');return d;
 }
 function renderStatus(d){
  if(!d.found){result.textContent='No trial authorisation is recorded yet. If you have already visited PayFast, please check again before starting another subscription.';return;}
  blocked=true;clearTimeout(expiryTimer);reference.value=d.reference;by('plan-panel').hidden=true;by('consent-panel').hidden=true;by('payment-panel').hidden=true;handoff.replaceChildren();showVerification();progress('verify');
  by('cancel').hidden=d.canCancel!==true;by('member-home').hidden=!(d.trialActive===true||d.paidAccess===true);summary(d.plan,d.recurringMinor,d.billingDate);
  const messages={trial_active:'Your seven-day PLUS trial is active. Enjoy a little more light in your day.',paid_membership:d.paidAccess?'Your paid PLUS membership is active.':'Manage your paid subscription from your account.',cancellation_pending:'Your cancellation request is recorded. PayFast confirmation is still pending. Please check again.',cancelled:'PayFast has confirmed cancellation of the known trial mandate.',awaiting_setup:'We are waiting for secure confirmation from PayFast. Your trial has not started yet.',trial_not_active:'Your trial is not currently active. Check your account or contact us if you need help.'};
  result.textContent=messages[d.state]||'Your membership status is being verified.';
  if(d.trialActive===true&&Number.isSafeInteger(d.trialEndsAtMs))result.textContent+=' Trial access ends '+new Date(d.trialEndsAtMs).toLocaleString('en-ZA',{timeZone:'Africa/Johannesburg'})+' (SAST).';
  status.textContent=d.trialActive===true||d.paidAccess===true?'Welcome to KINDELORA PLUS.':'Your membership status';
 }
 async function inspect(){const ref=reference.value.trim();if(!validRef(ref))throw Error('invalid_reference');const d=await readStatus(ref);renderStatus(d);return d;}
 async function autoInspect(ref){reference.value=ref;showVerification(true);result.textContent='Checking PayFast confirmation…';for(let i=0;i<3;i++){const d=await inspect();if(d.found&&d.state!=='awaiting_setup')return;if(i<2)await sleep(2500);}result.textContent+=' You can check again or request cancellation.';}
 by('inspect').addEventListener('click',()=>run(inspect,()=>{result.textContent='Status unavailable. Please check again before authorising another subscription.';}));
 by('cancel').addEventListener('click',()=>run(async()=>{
  const ref=reference.value.trim();if(!validRef(ref))throw Error('invalid_reference');
  if(!window.confirm('Cancel your trial? Your trial access will end and we will request cancellation of the recurring mandate.'))return;
  const r=await fetch('/api/member/trial-live-cancel',{...options,method:'POST',signal:AbortSignal.timeout(45000),headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({reference:ref,explicit:true})}),d=await r.json();
  if(!r.ok||d.ok!==true)throw Error('cancellation_unavailable');
  await inspect();
 },()=>{result.textContent='Cancellation has not been confirmed. Check your status or contact us before billing.';}));
 by('recovery-toggle').addEventListener('click',()=>{if(by('verification-panel').hidden)showVerification();else if(!blocked){by('verification-panel').hidden=true;by('recovery-toggle').setAttribute('aria-expanded','false');}});
 async function resume(ref){resetQuote();reference.value=ref;const d=await call({action:'resume',reference:ref});if(d.stage==='review'&&d.offer?.reference===ref){showOffer(d.offer);if(receiptProof&&receiptReference===ref)by('notice-status').textContent='Agreement received through your secure email link. Confirm the terms to continue.';return;}
  if(d.reference!==ref)throw Error('reference_mismatch');if(d.stage==='management'){blocked=true;await autoInspect(ref);return;}if(d.stage==='expired'){by('quote-status').textContent='This quote has expired. Refresh to review a new quote.';by('quote').hidden=false;return;}throw Error('resume_unavailable');
 }
 start.addEventListener('click',()=>run(async()=>{
  if(!fresh()||!consent.checked||blocked)throw Error('consent_required');
  const o=offer,terms={quoteRef:o.quoteRef,explicit:true,termsVersion:o.termsVersion};
  by('notice-status').textContent='Sending and securely verifying your agreement…';
  if(receiptProof&&receiptReference===o.reference&&!noticeDelivered){const n=await call({action:'confirm-receipt',...terms,proof:receiptProof});noticeAccepted=n.noticeAccepted===true;noticeDelivered=n.noticeDelivered===true;receiptProof=null;receiptReference=null;}
  if(!noticeAccepted){const n=await call({action:'notice',...terms});noticeAccepted=n.noticeAccepted===true;noticeDelivered=n.noticeDelivered===true;}
  if(!noticeAccepted)throw Error('notice_not_confirmed');
  for(let i=0;!noticeDelivered&&i<5;i++){if(i)await sleep(2500);if(!fresh())throw Error('quote_expired_or_changed');const n=await call({action:'verify-notice',...terms});noticeDelivered=n.noticeDelivered===true;}
  if(!noticeDelivered){by('notice-status').textContent='Your agreement is on its way. Continue again to check delivery, or open the secure link in your agreement email. No duplicate email will be sent.';return;}
  if(!fresh()||!consent.checked)throw Error('quote_expired_or_changed');
  // Persist the reference in navigation before a potentially ambiguous handoff.
  blocked=true;history.replaceState(null,'',location.pathname+'?reference='+o.reference);
  by('notice-status').textContent='Agreement confirmed. Opening secure PayFast…';
  const d=await call({action:'start',...terms}),r=d.redirect;
  const allowed=['merchant_id','merchant_key','return_url','cancel_url','notify_url','m_payment_id','amount','item_name','subscription_type','billing_date','recurring_amount','frequency','cycles','signature'],returnUrl=location.origin+'/trial-checkout.html?reference='+o.reference;
  if(d.reference!==o.reference||r?.action!=='https://www.payfast.co.za/eng/process'||r.method!=='POST'||!r.fields||Object.keys(r.fields).length!==allowed.length||allowed.some(k=>typeof r.fields[k]!=='string'||!r.fields[k])||r.fields.m_payment_id!==o.reference||r.fields.amount!=='0.00'||r.fields.recurring_amount!==(o.recurringMinor/100).toFixed(2)||r.fields.billing_date!==o.billingDate||r.fields.frequency!==(o.plan==='monthly'?'3':'6')||r.fields.subscription_type!=='1'||r.fields.cycles!=='0'||r.fields.return_url!==returnUrl||r.fields.cancel_url!==returnUrl||r.fields.notify_url!==location.origin+'/api/payfast/trial-live-itn'||!(/^[a-f0-9]{32}$/.test(r.fields.signature))||!fresh())throw Error('invalid_handoff');
  const form=document.createElement('form');form.method='POST';form.action=r.action;for(const k of allowed){const input=document.createElement('input');input.type='hidden';input.name=k;input.value=r.fields[k];form.append(input);}
  const button=document.createElement('button');button.type='submit';button.className='primary';button.textContent='Open secure PayFast';form.append(button);handoff.replaceChildren(form);
  clearTimeout(expiryTimer);by('plan-panel').hidden=true;by('consent-panel').hidden=true;by('payment-panel').hidden=false;showVerification();status.textContent='Opening secure PayFast. Check your membership status before trying again if the page does not open.';
  let submitted=false;form.addEventListener('submit',e=>{if(submitted||!fresh()){e.preventDefault();return;}submitted=true;button.disabled=true;});
  expiryTimer=setTimeout(()=>{if(form.isConnected){handoff.replaceChildren();by('payment-panel').hidden=true;status.textContent='Your handover has expired. Check your membership status before continuing.';}},Math.max(0,o.expiresAtMs-Date.now()));
  form.requestSubmit(button);
 },e=>{if(blocked){by('plan-panel').hidden=true;by('consent-panel').hidden=true;showVerification(true);result.textContent='The handover could not be confirmed. Check your membership status before any retry.';status.textContent='No new handover will be issued from this page.';}else{by('notice-status').textContent=failMessage(e);if(!fresh())by('quote').hidden=false;}}));
 async function boot(){
  const params=new URLSearchParams(location.search),saved=params.get('reference'),selected=params.get('plan');
  if(['monthly','annual'].includes(selected)){plan.value=selected;choices.forEach(x=>x.checked=x.value===selected);}
  if(validRef(saved)){const proof=new URLSearchParams(location.hash.slice(1)).get('receipt');if(/^[a-f0-9]{64}$/.test(proof||'')){receiptProof=proof;receiptReference=saved;}}
  if(location.hash)history.replaceState(null,'',location.pathname+location.search);
  try{const existing=await readStatus();if(existing.found){qa.hidden=false;by('hero-pill').hidden=false;renderStatus(existing);if(existing.state==='awaiting_setup')await run(()=>autoInspect(existing.reference));return;}}catch{}
  const r=await fetch(endpoint,{...options,signal:AbortSignal.timeout(15000)}),d=await r.json();
  if(!r.ok||d.ok!==true||d.trialAvailable!==true)throw Error('unavailable');
  qa.hidden=false;by('hero-pill').hidden=false;status.textContent='Choose your PLUS membership.';
  if(validRef(saved))await run(()=>resume(saved),e=>{blocked=true;showVerification(true);result.textContent=failMessage(e);});
  else await run(generate,quoteError);
 }
 window.addEventListener('pageshow',event=>{if(event.persisted){handoff.replaceChildren();location.reload();}});
 boot().catch(()=>{status.textContent='The trial option is currently unavailable. No new card authorisation has been requested.';by('unavailable').hidden=false;});
})();
