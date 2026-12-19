import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const origin='http://127.0.0.1:8765',memberId='fixture-cardfree-user',termsVersion='kin-card-free-trial-v1';
const browser=await chromium.launch({headless:true});
await mkdir('cx-qa-artifacts',{recursive:true});
const json=(route,data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
try{
 for(const width of [320,360,390,393,412,430,768,1440]){
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
  let state='sign_in',posts=0,expiry=Date.now()+7*86400000,sub=false;
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await context.route('**/api/**',route=>json(route,{},503));
  await context.route('**/api/plus/subscription',route=>json(route,sub?{active:true,reason:'complimentary_trial',expiresAtMs:expiry}:{active:false,reason:'not_entitled'}));
  await context.route('**/api/member/complimentary-trial',async route=>{
   if(route.request().method()==='POST'){
    posts++;const body=route.request().postDataJSON();
    assert.equal(body.expectedMemberId,memberId);assert.equal(body.termsVersion,termsVersion);assert.equal(body.confirmed,true);
    state=body.action==='start'?'active':'ended';sub=state==='active';
   }
   return json(route,{state,termsVersion,...(state==='sign_in'?{}:{memberId}),...(state==='active'||state==='ended'?{expiresAtMs:expiry}:{})});
  });
  const page=await context.newPage();
  async function assertProminentOffer(){
   const offer=page.locator('[data-complimentary-offer]').first();
   assert.ok(await offer.evaluate(a=>{const r=a.getBoundingClientRect(),dock=document.querySelector('.kc-mobile-dock');const bottom=dock&&getComputedStyle(dock).display!=='none'?Math.min(innerHeight,dock.getBoundingClientRect().top):innerHeight;return r.height>=44&&r.top>=0&&r.bottom<=bottom&&r.left>=0&&r.right<=innerWidth+1;}),'available trial offer is a visible, touch-sized first-fold CTA at '+width);
  }
  // Home offer is a real direct link only after server says available.
  await page.goto(origin+'/');
  await page.getByText('Start My FREE 7-Day PLUS Trial',{exact:true}).first().waitFor();
  await assertProminentOffer();
  assert.equal(await page.locator('[data-complimentary-offer]').first().getAttribute('href'),'/complimentary-pass.html');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.screenshot({path:'cx-qa-artifacts/cardfree-home-'+width+'.png',fullPage:true});
  await page.goto(origin+'/discover-plus.html');
  await page.getByText('Start My FREE 7-Day Trial',{exact:true}).first().waitFor();
  await assertProminentOffer();
  assert.ok(await page.locator('#trial-information').isVisible());
  await page.screenshot({path:'cx-qa-artifacts/cardfree-plus-'+width+'.png',fullPage:true});
  await page.goto(origin+'/complimentary-pass.html');
  await page.locator('#pass-guest').waitFor({state:'visible'});
  assert.equal(await page.locator('#pass-start').isVisible(),false);
  assert.equal(posts,0);
  assert.ok(await page.locator('#pass-guest a').first().getAttribute('href').then(s=>s.includes('trial=complimentary')));
  state='eligible';await page.reload();await page.locator('#pass-start').waitFor({state:'visible'});
  await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement.className),'skip');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.screenshot({path:'cx-qa-artifacts/cardfree-eligible-'+width+'.png',fullPage:true});
  await page.locator('#pass-start button').click();assert.equal(posts,0); // required checkbox blocks submit
  await page.locator('#pass-start input').check();await page.locator('#pass-start button').click();
  await page.locator('#pass-active').waitFor({state:'visible'});assert.equal(posts,1);
  assert.match(await page.locator('#pass-status').innerText(),/complimentary PLUS trial is active/);
  assert.ok((await page.locator('#pass-expiry').innerText()).length>5);
  await page.screenshot({path:'cx-qa-artifacts/cardfree-active-'+width+'.png',fullPage:true});
  await page.goto(origin+'/');await page.locator('#kc-plus-identity').waitFor({state:'visible'});
  assert.match(await page.locator('#kc-plus-identity').innerText(),/PLUS TRIAL/);
  assert.match(await page.locator('#kc-plus-identity').innerText(),/no billing/i);
  assert.equal(await page.locator('#kc-plus-identity a').getAttribute('href'),'/complimentary-pass.html');
  assert.equal(await page.locator('[data-complimentary-offer]').first().isVisible(),false);
  await page.goto(origin+'/complimentary-pass.html');await page.locator('#pass-active').waitFor({state:'visible'});
  await page.locator('#pass-active summary').click();await page.locator('#pass-end input').check();await page.locator('#pass-end button').click();
  await page.locator('#pass-expired').waitFor({state:'visible'});assert.equal(posts,2);assert.equal(await page.locator('#pass-start').isVisible(),false);
  await page.screenshot({path:'cx-qa-artifacts/cardfree-ended-'+width+'.png',fullPage:true});
  state='unavailable';await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/member/complimentary-trial')),page.goto(origin+'/')]);
  assert.equal(await page.locator('[data-complimentary-note]').first().isVisible(),false);
  assert.equal(await page.locator('[data-complimentary-offer]').first().innerText(),'Discover your free 7-day trial');
  assert.equal(await page.locator('[data-complimentary-offer]').first().getAttribute('href'),'/discover-plus.html#trial-information');
  await context.close();
 }
}finally{await browser.close()}
