// All API and provider traffic is intercepted. No real payment or email.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root)),origin='https://kindelora.pages.dev';
const browser=await chromium.launch({headless:true});
try{
 for(const [width,height] of [[320,720],[393,852],[1440,900]]){
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage(),errors=[],actions=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  let deny=false,offer=null,reserved=false,posted=0,lookups=0,noticeSent=false,cancelled=false;
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
   if(u.href==='https://www.payfast.co.za/eng/process'){
    assert.equal(req.method(),'POST');const p=new URLSearchParams(req.postData());
    assert.equal(p.get('amount'),'0.00');assert.equal(p.get('recurring_amount'),(offer.recurringMinor/100).toFixed(2));assert.equal(p.get('frequency'),offer.plan==='monthly'?'3':'6');assert.equal(p.get('billing_date'),offer.billingDate);assert.equal(p.get('m_payment_id'),offer.reference);posted++;
    return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Isolated provider fixture</title><a id="provider-return" href="'+origin+'/trial-checkout.html?reference='+offer.reference+'">Return after simulated authorisation</a>'});
   }
   if(u.origin!==origin)return route.abort();
   if(u.pathname==='/api/member/trial-live-status'){
    if(!reserved)return json({ok:true,found:false});
    return json({ok:true,found:true,reference:offer.reference,plan:offer.plan,recurringMinor:offer.recurringMinor,billingDate:offer.billingDate,trialEndsAtMs:Date.now()+604800000,state:cancelled?'cancelled':'trial_active',trialActive:!cancelled,paidAccess:false,canCancel:!cancelled,cancelConfirmed:cancelled});
   }
   if(u.pathname==='/api/member/trial-live-cancel'){
    assert.equal(req.method(),'POST');assert.deepEqual(req.postDataJSON(),{reference:offer.reference,explicit:true});cancelled=true;return json({ok:true,confirmed:true});
   }
   if(u.pathname==='/api/member/trial-live-checkout'){
    if(req.method()==='GET')return json({ok:true,trialAvailable:!deny,immediateOptionUnchanged:true});
    const body=req.postDataJSON(),base={ok:true,environment:'live',grantEntitlement:false};actions.push(body);
    if(body.action==='quote'){
     const expires=Date.now()+590000,bill=Math.ceil((expires+604800000+7200000)/86400000)*86400000-7200000,id=String(actions.length).padStart(48,'0');
     offer={quoteRef:'live_trial_fx_'+id,reference:'kin_live_trial_'+id,plan:body.plan,usdMinor:body.plan==='monthly'?899:8999,currency:'ZAR',initialMinor:0,recurringMinor:body.plan==='monthly'?15722:157220,trialDays:7,termsVersion:'oppel-trial-v1-2026-12-06',billingDate:new Date(bill+7200000).toISOString().slice(0,10),earliestChargeMs:bill,expiresAtMs:expires};
     return json({...base,offer});
    }
    if(body.action==='resume'){assert.equal(body.reference,offer.reference);return json({...base,stage:'review',offer});}
    if(body.action==='notice'){assert.equal(body.explicit,true);assert.equal(body.quoteRef,offer.quoteRef);noticeSent=true;return json({...base,noticeAccepted:true,noticeDelivered:false});}
    if(body.action==='verify-notice'){assert.equal(noticeSent,true);lookups++;return json({...base,noticeAccepted:true,noticeDelivered:lookups>1});}
    if(body.action==='start'){
     assert.equal(lookups>1,true);assert.equal(body.explicit,true);assert.equal(body.termsVersion,offer.termsVersion);assert.equal(reserved,false);reserved=true;
     const returnUrl=origin+'/trial-checkout.html?reference='+offer.reference;
     return json({...base,reference:offer.reference,redirect:{action:'https://www.payfast.co.za/eng/process',method:'POST',fields:{merchant_id:'12345678',merchant_key:'fixture',return_url:returnUrl,cancel_url:returnUrl,notify_url:origin+'/api/payfast/trial-live-itn',m_payment_id:offer.reference,amount:'0.00',item_name:'fixture',subscription_type:'1',billing_date:offer.billingDate,recurring_amount:(offer.recurringMinor/100).toFixed(2),frequency:offer.plan==='monthly'?'3':'6',cycles:'0',signature:'a'.repeat(32)}}});
    }
    throw Error('unexpected action');
   }
   const files={'/trial-checkout.html':'text/html','/trial-checkout.js':'text/javascript','/trial-sandbox-qa.css':'text/css','/icon.svg':'image/svg+xml','/assets/kindelora-monday-cinematic-bg.webp':'image/webp'};
   if(files[u.pathname]){const headers=u.pathname==='/trial-checkout.html'?{'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self' https://www.payfast.co.za https://payment.payfast.io"}:{};return route.fulfill({contentType:files[u.pathname],headers,body:read(u.pathname.slice(1))});}
   return route.abort();
  });
  const click=id=>page.locator('#'+id).click(),visible=id=>page.locator('#'+id).isVisible();
  deny=true;await page.goto(origin+'/trial-checkout.html');await page.locator('#unavailable').waitFor();
  assert.equal(await visible('qa'),false);assert.equal(await visible('hero-pill'),false);assert.equal(actions.length,0);assert.equal(posted,0);
  deny=false;const plan=width===393?'annual':'monthly';
  await page.goto(origin+'/trial-checkout.html?plan='+plan);await page.locator('#consent-panel').waitFor();await page.waitForFunction(()=>!document.getElementById('qa').hasAttribute('aria-busy'));
  assert.equal(await page.locator('#plan').inputValue(),plan);assert.equal(await page.locator('#start').isEnabled(),false);assert.equal(await visible('verification-panel'),false);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const ref=offer.reference;await page.goto(origin+'/trial-checkout.html?reference='+ref);await page.locator('#consent-panel').waitFor();await page.waitForFunction(()=>!document.getElementById('qa').hasAttribute('aria-busy'));
  assert.equal(actions.filter(x=>x.action==='quote').length,1);assert.equal(actions.filter(x=>x.action==='notice').length,0);assert.equal(await page.locator('#start').isEnabled(),false);
  await page.locator('#consent').check();await click('start');await page.locator('#provider-return').waitFor({timeout:20000});assert.equal(posted,1);
  deny=true;await page.locator('#provider-return').click();await page.locator('#member-home').waitFor();assert.equal(await visible('plan-panel'),false);assert.equal(await page.locator('#reference').inputValue(),ref);assert.match(await page.locator('#result').textContent(),/trial is active/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);assert.deepEqual(actions.map(x=>x.action),['quote','resume','notice','verify-notice','verify-notice','start']);
  await click('cancel');await page.waitForFunction(()=>document.getElementById('result')?.textContent.includes('confirmed cancellation'));
  assert.equal(await visible('cancel'),false);assert.equal(await visible('member-home'),false);assert.equal(posted,1);
  assert.deepEqual(errors,[]);await context.close();console.log('PASS '+width+'px: gated availability, exact terms, one native provider POST, automatic verified membership and independent cancellation management');
 }
}finally{await browser.close();}
