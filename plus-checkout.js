'use strict';
(()=>{
 const plans={monthly:{name:'Monthly',price:'$8.99 USD',term:'Every month'},annual:{name:'Annual',price:'$89.99 USD',term:'Every year'}};
 const buttons={monthly:document.getElementById('monthly'),annual:document.getElementById('annual')};
 const submit=document.getElementById('checkout-submit'),status=document.getElementById('checkout-status');
 let checkoutEnabled=false,signInRequired=false;
 let selected='monthly',busy=false,handoffPending=false;
 function choose(id){if(busy||!Object.hasOwn(plans,id))return;selected=id;for(const link of document.querySelectorAll('a[href^="/plus-account.html"]'))link.href='/plus-account.html?checkoutPlan='+id;for(const [key,button] of Object.entries(buttons))button.setAttribute('aria-pressed',String(key===id));const p=plans[id];for(const [field,value] of Object.entries({'summary-plan':p.name,'summary-price':p.price,'summary-term':p.term,'summary-total':p.price}))document.getElementById(field).textContent=value;}
 for(const [id,button] of Object.entries(buttons))button.addEventListener('click',()=>choose(id));
 function message(value){status.textContent=value;}
 submit.disabled=true; message('Checking secure checkout…');
 fetch('/api/member/commercial-readiness',{credentials:'same-origin',cache:'no-store'}).then(async r=>{if(r.status===401){signInRequired=true;submit.textContent='Sign in to continue';submit.disabled=false;message('Sign in to your verified account to continue.');return;} if(!r.ok)throw Error('readiness'); const d=await r.json();checkoutEnabled=d.productionPrerequisitesReady===true;submit.disabled=!checkoutEnabled;submit.textContent=checkoutEnabled?'Continue securely to PayFast':'Checkout temporarily unavailable';message(checkoutEnabled?'Review and authorise your payment securely at PayFast.':'Secure checkout is temporarily unavailable. No payment has been taken.');}).catch(()=>{submit.textContent='Checkout temporarily unavailable';message('Unable to check payment availability. Refresh to try again.');});
 submit.addEventListener('click',async()=>{
  if(busy)return;
  if(signInRequired){location.assign('/plus-account.html?checkoutPlan='+selected);return;}
  if(!checkoutEnabled){message('Secure checkout is currently unavailable. No payment has been taken.');return;}
  busy=true;submit.disabled=true;message('Preparing your secure checkout…');
  try{
   const response=await fetch('/api/plus/checkout',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({plan:selected}),cache:'no-store'});
   if(response.status===401){location.assign('/plus-account.html?checkoutPlan='+selected);return;}
   if(response.status===409){const detail=await response.json().catch(()=>null);if(detail?.reason==='checkout_already_pending_or_active'){const seconds=detail.retryAfterSeconds;if(detail.pendingCheckout===true&&Number.isInteger(seconds)&&seconds>=1&&seconds<=600){const minutes=Math.ceil(seconds/60);message('Your earlier checkout is still reserved. If you cancelled at PayFast and no payment is awaiting confirmation, check My KINDELORA and try again in about '+minutes+' minute'+(minutes===1?'':'s')+'. No new checkout was created.');}else{message('An earlier checkout or membership is already recorded. Check My KINDELORA before trying again. No new checkout was created.');}return;}if(detail?.reason==='membership_already_active'){message('You already have an active KINDELORA PLUS membership. Visit My KINDELORA to enjoy your benefits. No payment has been taken.');return;}}
   if(!response.ok){message(response.status===503?'Secure payments are temporarily unavailable. No payment has been taken. Please try again later.':'Unable to prepare checkout. No payment has been taken. Please try again.');return;}
   const result=await response.json();
   const redirect=result?.redirect;
   if(result?.ok!==true||result.checkoutReady!==true||redirect?.action!=='https://www.payfast.co.za/eng/process'||redirect?.method!=='POST'||!redirect.fields||typeof redirect.fields!=='object'||Array.isArray(redirect.fields))throw Error('Invalid payment handoff');
   const allowed=new Set(['merchant_id','merchant_key','return_url','cancel_url','notify_url','m_payment_id','amount','item_name','subscription_type','frequency','cycles','recurring_amount','signature']);
   if(Object.keys(redirect.fields).some(k=>!allowed.has(k))||!['merchant_id','merchant_key','m_payment_id','amount','signature'].every(k=>typeof redirect.fields[k]==='string'&&redirect.fields[k].length>0))throw Error('Invalid payment fields');
   const form=document.createElement('form');form.method='POST';form.action=redirect.action;form.setAttribute('aria-label','Secure PayFast handover');
   for(const [key,value] of Object.entries(redirect.fields)){if(typeof value!=='string')throw Error('Invalid payment field');const input=document.createElement('input');input.type='hidden';input.name=key;input.value=value;form.appendChild(input);}
   submit.after(form);handoffPending=true;message('Your checkout is prepared. Select Continue to PayFast below to review your payment.');
   const proceed=document.createElement('button');proceed.type='submit';proceed.className='primary';proceed.textContent='Continue to PayFast';form.appendChild(proceed);
   let handoffTimer,blocked=false;
   document.addEventListener('securitypolicyviolation',event=>{
    if(event.disposition==='report')return;
    if(event.effectiveDirective==='form-action'||event.violatedDirective==='form-action'){
     blocked=true;clearTimeout(handoffTimer);
     let host='unavailable';try{const url=new URL(event.blockedURI);if(url.protocol==='https:'&&/^[a-z0-9.-]{1,253}$/.test(url.hostname))host=url.hostname;}catch{}
     message('Browser security policy blocked the payment handover (destination host: '+host+'). Please check My KINDELORA before attempting another checkout.');
    }
   });
   form.addEventListener('submit',()=>{proceed.disabled=true;message('Opening PayFast for final payment review…');handoffTimer=setTimeout(()=>{if(!blocked)message('PayFast has not opened yet. Check My KINDELORA before starting another checkout.');},12000);},{once:true});
   return;
  }catch{message('Secure checkout could not be prepared. No payment has been taken. Please try again.');}
  finally{if(!handoffPending){busy=false;submit.disabled=!checkoutEnabled;}}
 });
 choose(new URLSearchParams(location.search).get('plan')==='annual'?'annual':'monthly');
})();