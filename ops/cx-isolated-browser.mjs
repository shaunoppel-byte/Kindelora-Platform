import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true});
try {
 for(const width of [360,390,768,1440]){
  const context=await browser.newContext({viewport:{width,height:844}});
  await context.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await context.route('**/api/**',route=>route.fulfill({status:503,contentType:'application/json',body:'{}'}));
  const page=await context.newPage();
  for(const path of ['/','/discover-products.html','/discover-plus.html']){
   await page.goto('http://127.0.0.1:8765'+path);
   assert.equal(await page.locator('h1').count(),1,path);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path+' horizontal overflow '+width);
   assert.ok(await page.locator('nav[aria-label="Main navigation"]').isVisible());
   if(width<=760) assert.ok(await page.locator('.kc-mobile-dock').isVisible());
   console.log(JSON.stringify({width,path,height:await page.evaluate(()=>document.documentElement.scrollHeight)}));
  }
  await page.goto('http://127.0.0.1:8765/');
  assert.equal(await page.locator('main > section').count(),5);
  const compactHeight=await page.evaluate(()=>document.documentElement.scrollHeight);
  await page.goto('http://127.0.0.1:8765/qa/cx-original-homepage.html');
  await page.evaluate(()=>document.fonts.ready);
  const baselineHeight=await page.evaluate(()=>document.documentElement.scrollHeight);
  console.log(JSON.stringify({width,compactHeight,baselineHeight,reductionPercent:Math.round(100*(1-compactHeight/baselineHeight))}));
  await page.goto('http://127.0.0.1:8765/');
  await page.locator('main a[href="/discover-plus.html"]').first().click();
  assert.ok(page.url().endsWith('/discover-plus.html'));
  assert.match(await page.locator('main').innerText(),/\$89\.99/);
  await page.goto('http://127.0.0.1:8765/#membership');
  await page.waitForURL('**/experience-centre-preview.html#membership');
  // The membership button is navigation only; the actual payment control must fail closed.
  await page.locator('#plus-checkout-button').click();
  await page.waitForURL('**/plus-checkout.html?plan=monthly');
  await page.waitForLoadState('networkidle');
  assert.ok(await page.locator('#checkout-submit').isDisabled());
  assert.equal(await page.locator('form[action^="https://"]').count(),0);
  await context.close();
 }
} finally {await browser.close();}
