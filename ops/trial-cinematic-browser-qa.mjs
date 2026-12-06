// Isolated browser QA: all API and hosted provider requests intercepted.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root)),origin='https://kindelora.pages.dev';
const browser=await chromium.launch({headless:true});
try{
 for(const [width,height] of [[320,720],[393,852],[1440,900]]){
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage(),errors=[],actions=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',r=>{if(r.isNavigationRequest())console.log('Navigation request failed:',new URL(r.url()).origin,r.failure()?.errorText);});
  let deny=false,offer=null,reserved=false,posted=0,lookups=0,noticeSent=false,holdDelivery=false;
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
   if(u.href==='https://sandbox.payfast.co.za/eng/process'){
    assert.equal(req.method(),'POST');const p=new URLSearchParams(req.postData());assert.equal(p.get('amount'),'0.00');assert.equal(p.get('frequency'),offer.plan==='monthly'?'3':'6');assert.equal(p.get('billing_date'),offer.billingDate);assert.equal(p.get('recurring_amount'),(offer.recurringMinor/100).toFixed(2));assert.equal(p.get('m_payment_id'),offer.reference);posted++;
    // Fulfill the provider document, not a network redirect: Playwright routes
    // only the first URL in a redirect chain. Explicitly simulate the user's
    // provider return so no request can escape to the real website.
    return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Sandbox fixture</title><h1>Hosted sandbox fixture</h1><a id="provider-return" href="'+origin+'/trial-sandbox-qa.html?reference='+offer.reference+'">Return after simulated provider authorisation</a>'});
   }
   if(u.origin!==origin)return route.abort();
   if(u.pathname==='/api/member/trial-sandbox'){
    if(req.method()==='GET')return deny?json({ok:false},404):json({ok:true,environment:'sandbox',hostedQaAvailable:true,customerTrialLive:false});
    const body=req.postDataJSON();actions.push(body);const base={ok:true,environment:'sandbox',grantEntitlement:false};
    if(body.action==='quote'){offer={quoteRef:'quote_fixture_'+actions.length,reference:'trial_fixture_'+actions.length,plan:body.plan,currency:'ZAR',initialMinor:0,recurringMinor:body.plan==='monthly'?16182:161982,trialDays:7,termsVersion:'fixture-v1',billingDate:'2026-12-15',expiresAtMs:Date.now()+590000};return json({...base,offer});}
    if(body.action==='resume'){assert.equal(body.reference,offer.reference);return json(reserved?{...base,stage:'verification',reference:offer.reference}:{...base,stage:'review',offer});}
    if(body.action==='notice'){assert.equal(body.explicit,true);assert.equal(body.quoteRef,offer.quoteRef);noticeSent=true;return json({...base,noticeAccepted:true,noticeDelivered:false});}
    if(body.action==='verify-notice'){assert.equal(noticeSent,true);lookups++;return json({...base,noticeAccepted:true,noticeDelivered:!holdDelivery&&lookups>1});}
    if(body.action==='start'){assert.equal(lookups>1,true);assert.equal(body.explicit,true);assert.equal(body.termsVersion,offer.termsVersion);reserved=true;return json({...base,reference:offer.reference,redirect:{action:'https://sandbox.payfast.co.za/eng/process',method:'POST',fields:{merchant_id:'10000000',merchant_key:'fixture',return_url:origin+'/trial-sandbox-qa.html',cancel_url:origin+'/trial-sandbox-qa.html',notify_url:origin+'/api/payfast/trial-sandbox-itn',m_payment_id:offer.reference,amount:'0.00',item_name:'fixture',subscription_type:'1',billing_date:offer.billingDate,recurring_amount:(offer.recurringMinor/100).toFixed(2),frequency:offer.plan==='monthly'?'3':'6',cycles:'0',signature:'fixture'}}});}
    if(['status','cancel'].includes(body.action)){assert.equal(reserved,true);return json({...base,reference:body.reference,providerObserved:true,scheduleVerified:true,cancelled:body.action==='cancel'});}
    throw Error('unexpected action');
   }
   const files={'/trial-sandbox-qa.html':'text/html','/trial-sandbox-qa.css':'text/css','/trial-sandbox-qa.js':'text/javascript','/icon.svg':'image/svg+xml','/assets/kindelora-monday-cinematic-bg.webp':'image/webp'};
   if(files[u.pathname]){const headers=u.pathname==='/trial-sandbox-qa.html'?{'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self' https://sandbox.payfast.co.za https://www.payfast.co.za"}:{};return route.fulfill({contentType:files[u.pathname],headers,body:read(u.pathname.slice(1))});}
   return route.abort();
  });
  const click=async id=>page.locator('#'+id).click(),visible=async id=>page.locator('#'+id).isVisible(),enabled=async id=>page.locator('#'+id).isEnabled();
  await page.goto(origin+'/trial-sandbox-qa.html');await page.locator('#consent-panel').waitFor();
  await page.waitForFunction(()=>!document.getElementById('qa').hasAttribute('aria-busy'));
  assert.equal(await visible('quote'),false);assert.equal(await visible('verification-panel'),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const plan=width===393?'annual':'monthly';
  if(plan==='annual'){await page.locator('.plan-card').nth(1).click();await page.waitForFunction(()=>!document.getElementById('qa').hasAttribute('aria-busy')&&document.getElementById('summary-plan').textContent==='Annual');}
  assert.equal(await page.locator('#plan').inputValue(),plan);
  // Reopen the agreement link before checkout: it restores the exact offer,
  // not a payment confirmation, and does not send an email automatically.
  const ref=offer.reference,quotes=actions.filter(x=>x.action==='quote').length;
  await page.goto(origin+'/trial-sandbox-qa.html?reference='+ref);await page.locator('#consent-panel').waitFor();
  await page.waitForFunction(()=>!document.getElementById('qa').hasAttribute('aria-busy'));
  assert.equal(actions.filter(x=>x.action==='quote').length,quotes);
  assert.equal(await visible('verification-panel'),false);assert.equal(await enabled('start'),false);
  assert.match(await page.locator('#terms').textContent(),/0[,.]00/);assert.equal(await page.locator('#summary-date').textContent(),offer.billingDate);
  assert.equal(actions.filter(x=>x.action==='notice').length,0);
  await page.locator('#consent').check();await click('start');
  // No manual email or handover clicks. First prove a real native POST
  // reached the intercepted provider. Then simulate its return navigation.
  try{await page.locator('#provider-return').waitFor({timeout:20000});}catch(e){console.log('Fixture navigation evidence:',JSON.stringify({actions:actions.map(x=>x.action),posted,lookups,errors,origin:new URL(page.url()).origin}));throw e;}
  assert.equal(posted,1);await page.locator('#provider-return').click();
  await page.waitForFunction(()=>document.getElementById('result')?.textContent.includes('verified: yes'),null,{timeout:20000});
  assert.equal(posted,1);assert.equal(await page.locator('#reference').inputValue(),ref);assert.equal(await visible('new-test'),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(actions.slice(-6).map(x=>x.action),['notice','verify-notice','verify-notice','start','resume','status']);
  await click('cancel');await page.waitForFunction(()=>document.getElementById('result').textContent.includes('provider confirmed'));
  assert.equal(await visible('new-test'),true);assert.equal(posted,1);assert.equal(await page.locator('#handoff form').count(),0);
  // A slow mailbox must never trigger the provider POST before verified delivery.
  if(width===320){
   reserved=false;noticeSent=false;lookups=0;holdDelivery=true;
   const before=actions.length;
   await page.goto(origin+'/trial-sandbox-qa.html');await page.locator('#consent-panel').waitFor();
   await page.waitForFunction(()=>!document.getElementById('qa').hasAttribute('aria-busy'));
   await page.locator('#consent').check();await click('start');
   await page.waitForFunction(()=>document.getElementById('notice-status')?.textContent.includes('Continue again'),null,{timeout:25000});
   assert.equal(posted,1);
   assert.equal(actions.slice(before).filter(x=>x.action==='notice').length,1);
   assert.equal(actions.slice(before).filter(x=>x.action==='verify-notice').length,5);
   assert.equal(actions.slice(before).filter(x=>x.action==='start').length,0);
   holdDelivery=false;
   await click('start');await page.locator('#provider-return').waitFor({timeout:20000});
   assert.equal(posted,2);assert.equal(actions.slice(before).filter(x=>x.action==='notice').length,1);
   await page.locator('#provider-return').click();await page.waitForFunction(()=>document.getElementById('result')?.textContent.includes('verified: yes'));
   await click('cancel');await page.waitForFunction(()=>document.getElementById('result').textContent.includes('provider confirmed'));
   console.log('PASS: bounded delivery polling fails closed and explicit retry does not resend agreement');
  }
  deny=true;await page.goto(origin+'/trial-sandbox-qa.html');await page.waitForFunction(()=>document.getElementById('status').textContent.includes('not authorised'));assert.equal(await visible('qa'),false);
  assert.deepEqual(errors,[]);await context.close();console.log('PASS: '+width+'px automatic quote, one consent CTA, automatic email lookup, single sandbox POST, reference recovery, automatic confirmation, explicit cancellation and no overflow');
 }
}finally{await browser.close();}
