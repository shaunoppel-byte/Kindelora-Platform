// Isolated browser QA. All routes intercepted; no real API, mail or PayFast.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root)),origin='https://kindelora.pages.dev';
const browser=await chromium.launch({headless:true});
try{
 for(const [width,height] of [[320,720],[393,852],[1440,900]]){
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'}),page=await context.newPage(),errors=[],actions=[];
  page.on('pageerror',e=>errors.push(e.message));
  let deny=false,offer=null;
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
   if(u.origin!==origin)return route.abort();
   if(u.pathname==='/api/member/trial-sandbox'){
    if(req.method()==='GET')return deny?json({ok:false},404):json({ok:true,environment:'sandbox',hostedQaAvailable:true,customerTrialLive:false});
    const body=req.postDataJSON();actions.push(body);const base={ok:true,environment:'sandbox',grantEntitlement:false};
    if(body.action==='quote'){offer={quoteRef:'quote_fixture_123',reference:'trial_fixture_123',plan:body.plan,currency:'ZAR',initialMinor:0,recurringMinor:body.plan==='monthly'?16182:161982,trialDays:7,termsVersion:'fixture-v1',billingDate:'2026-12-15',expiresAtMs:Date.now()+590000};return json({...base,offer});}
    if(body.action==='notice')return json({...base,noticeAccepted:true,noticeDelivered:false});
    if(body.action==='verify-notice')return json({...base,noticeAccepted:true,noticeDelivered:true});
    if(body.action==='start')return json({...base,reference:offer.reference,redirect:{action:'https://sandbox.payfast.co.za/eng/process',method:'POST',fields:{merchant_id:'10000000',merchant_key:'fixture',return_url:origin+'/trial-sandbox-qa.html',cancel_url:origin+'/trial-sandbox-qa.html',notify_url:origin+'/api/payfast/trial-sandbox-itn',m_payment_id:offer.reference,amount:'0.00',item_name:'fixture',subscription_type:'1',billing_date:offer.billingDate,recurring_amount:(offer.recurringMinor/100).toFixed(2),frequency:offer.plan==='monthly'?'3':'6',cycles:'0',signature:'fixture'}}});
    if(['status','cancel'].includes(body.action))return json({...base,reference:body.reference,providerObserved:true,scheduleVerified:true,cancelled:body.action==='cancel'});
    throw Error('unexpected action');
   }
   const files={'/trial-sandbox-qa.html':'text/html','/trial-sandbox-qa.css':'text/css','/trial-sandbox-qa.js':'text/javascript','/icon.svg':'image/svg+xml','/assets/kindelora-monday-cinematic-bg.webp':'image/webp'};
   if(files[u.pathname])return route.fulfill({contentType:files[u.pathname],body:read(u.pathname.slice(1))});
   return route.abort();
  });
  const click=async id=>page.locator('#'+id).click(),visible=async id=>page.locator('#'+id).isVisible(),enabled=async id=>page.locator('#'+id).isEnabled();
  await page.goto(origin+'/trial-sandbox-qa.html');await page.locator('#qa').waitFor();
  assert.equal(await visible('consent-panel'),false);assert.equal(await visible('verification-panel'),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const plan=width===393?'annual':'monthly';
  if(plan==='annual')await page.locator('.plan-card').nth(1).click();
  assert.equal(await page.locator('#plan').inputValue(),plan);
  await click('quote');await page.locator('#consent-panel').waitFor();
  assert.equal(await enabled('start'),false);assert.equal(await enabled('send-notice'),false);
  assert.match(await page.locator('#terms').textContent(),/0[,.]00/);
  assert.equal(await page.locator('#summary-date').textContent(),offer.billingDate);
  await page.locator('#consent').check();await click('send-notice');
  await page.waitForFunction(()=>!document.getElementById('verify-notice').disabled);
  assert.equal(await enabled('start'),false);await click('verify-notice');
  await page.waitForFunction(()=>!document.getElementById('start').disabled);await click('start');
  await page.locator('#handoff form').waitFor();
  assert.equal(await page.locator('#handoff form').getAttribute('action'),'https://sandbox.payfast.co.za/eng/process');
  assert.equal(await page.locator('#handoff input[name=amount]').inputValue(),'0.00');
  assert.equal(await page.locator('#handoff input[name=frequency]').inputValue(),plan==='monthly'?'3':'6');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await click('inspect');await page.waitForFunction(()=>document.getElementById('result').textContent.includes('verified: yes'));
  await click('cancel');await page.waitForFunction(()=>document.getElementById('result').textContent.includes('provider confirmed'));
  assert.equal(await page.locator('#handoff form').count(),0);
  assert.deepEqual(actions.map(x=>x.action),['quote','notice','verify-notice','start','status','cancel']);
  assert.equal(actions[3].explicit,true);assert.equal(actions[3].termsVersion,offer.termsVersion);
  await page.goto(origin+'/trial-sandbox-qa.html?reference=trial_fixture_123');await page.locator('#verification-panel').waitFor();assert.equal(await page.locator('#reference').inputValue(),'trial_fixture_123');
  deny=true;await page.goto(origin+'/trial-sandbox-qa.html');await page.waitForFunction(()=>document.getElementById('status').textContent.includes('not authorised'));assert.equal(await visible('qa'),false);
  assert.deepEqual(errors,[]);await context.close();console.log('PASS: '+width+'px browser flow, consent, sandbox handoff, cancellation, recovery, anonymous denial and no overflow');
 }
}finally{await browser.close();}
