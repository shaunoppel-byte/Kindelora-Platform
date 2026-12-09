import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin='https://kindelora.pages.dev';
const browser=await chromium.launch({headless:true});
try{
 for(const [width,height,plan] of [[1440,900,'monthly'],[393,852,'annual'],[320,720,'monthly']]){
  const context=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce'}),page=await context.newPage();
  let writes=0;
  await context.route('**/*',async r=>{const req=r.request(),url=new URL(req.url());
   if(!['GET','HEAD'].includes(req.method())){writes++;return r.abort();}
   if(url.origin!==origin)return r.abort();
   return r.continue();
  });
  try{
   assert.equal((await page.goto(origin+'/wellbeing-start.html',{waitUntil:'domcontentloaded'})).status(),200);
   await page.locator('a[href="/plus-checkout.html?plan='+plan+'"]').click();
   await page.waitForURL(u=>u.pathname.replace(/\.html$/,'')==='/plus-checkout'&&u.searchParams.get('plan')===plan);
   await page.waitForFunction(()=>document.getElementById('checkout-submit')?.textContent==='Sign in to continue');
   assert.equal(await page.locator('#'+plan).getAttribute('aria-pressed'),'true');
   assert.equal((await page.locator('#summary-price').textContent()).trim(),plan==='monthly'?'$8.99 USD':'$89.99 USD');
   assert.equal(await page.locator('#trial-entry').isVisible(),false,'Trial must not be marketed while unavailable');
   assert.equal(await page.locator('#trial-owner-preview').isVisible(),false);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Checkout viewport overflow');
   await page.locator('#checkout-submit').click();
   await page.waitForURL(u=>u.pathname.replace(/\.html$/,'')==='/plus-account'&&u.searchParams.get('checkoutPlan')===plan);
   assert.ok(await page.locator('#login').isVisible());
   assert.ok(await page.locator('#register').isVisible());
   const guidance=page.locator('#registration-next-steps');
   assert.ok(await guidance.isVisible());
   assert.match(await guidance.textContent(),/return to this original tab and sign in/);
   assert.equal(await guidance.locator('a').getAttribute('href'),'#membership-plans');
   assert.ok(await page.locator('#membership-plans a[href="/plus-checkout.html?plan=monthly"]').isVisible());
   assert.ok(await page.locator('#membership-plans a[href="/plus-checkout.html?plan=annual"]').isVisible());
   assert.equal(writes,0,'Unexpected attempted write');
   console.log('PASS:',width+'px',plan,'live offer, selected price, safe sign-in redirect, plan retention and account forms; no submission');
  }finally{await context.close();}
 }
}finally{await browser.close();}
