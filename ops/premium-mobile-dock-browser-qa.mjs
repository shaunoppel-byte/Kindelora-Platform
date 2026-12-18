// Real Chromium layout; local origin and synthetic responses only.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {chromium} from 'playwright';
const origin='http://127.0.0.1:8765',core=['/','/discover-products.html','/discover-plus.html'];
const productRoutes=['/daily-practice.html','/wellbeing/reflect.html','/wellbeing-start.html','/my-kindelora.html','/affirmation-library.html','/motivational-monday.html','/kindness-studio.html','/seren-sample.html','/special-moments.html','/wellbeing/listening-collections.html','/introducing-kindelora.html','/experience-centre-preview.html','/wellbeing/member-hub.html'];
const browser=await chromium.launch({headless:true});
mkdirSync('cx-qa-artifacts',{recursive:true});
try{
 for(const width of [320,360,393,412,430,760,768,1440]){
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  let status='guest',trialMode='not_available';
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await context.route('**/api/**',route=>route.fulfill({status:503,contentType:'application/json',body:'{}'}));
  await context.route('**/api/plus/subscription',route=>route.fulfill({status:status==='guest'?401:status==='failure'?503:200,contentType:'application/json',body:JSON.stringify(status==='active'?{active:true,reason:'active'}:status==='trial'?{active:true,reason:'verified_live_trial'}:{active:false,reason:'authentication_required'})}));
  await context.route('**/api/member/trial-live-checkout',route=>{throw Error('Retired acquisition endpoint must not be requested by PLUS pages');});
  await context.route('**/api/member/complimentary-trial',route=>{assert.equal(route.request().method(),'GET');return route.fulfill({status:trialMode==='failure'?503:200,contentType:'application/json',body:JSON.stringify({state:trialMode==='not_available'?'unavailable':'eligible',termsVersion:trialMode==='bad_contract'?'invalid':'kin-card-free-trial-v1'})});});
  const page=await context.newPage();
  const checkDock=async path=>{
   const dock=page.locator('.kc-mobile-dock');
   if(width>760){assert.equal(await dock.isVisible(),false,path);return}
   assert.equal(await dock.isVisible(),true,path);
   const geometry=await dock.evaluate(e=>({box:e.getBoundingClientRect().toJSON(),links:[...e.querySelectorAll('a')].map(a=>({rect:a.getBoundingClientRect().toJSON(),icon:a.querySelector('svg').getBoundingClientRect().toJSON(),label:a.querySelector('span').getBoundingClientRect().toJSON(),text:a.innerText,scroll:a.scrollWidth,client:a.clientWidth}))}));
   assert.equal(geometry.links.length,5,path);
   const ys=geometry.links.map(a=>a.rect.top);
   assert.ok(Math.max(...ys)-Math.min(...ys)<=1,path+' whole dock is not one row: '+JSON.stringify(geometry));
   assert.ok(geometry.box.height<=82&&geometry.box.width<=width+1&&Math.abs(geometry.box.bottom-844)<=2,path+' dock footprint '+JSON.stringify(geometry.box));
   for(const a of geometry.links)assert.ok(a.rect.width>=44&&a.rect.height>=44&&a.rect.left>=-1&&a.rect.right<=width+1&&a.icon.width>=18&&a.label.width<=a.rect.width&&a.scroll<=a.client+1,path+' incorrect target '+JSON.stringify(a));
   assert.equal(await dock.locator('a[aria-current]').count(),1,path);
   // Footer and last content must remain reachable above the fixed dock.
   if(core.includes(path)||path==='/daily-practice.html'){await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));const footer=await page.locator('footer').boundingBox();assert.ok(footer&&footer.y+footer.height<=geometry.box.y+2,path+' footer is obscured');await page.evaluate(()=>scrollTo(0,0));}
  };
  for(const mode of ['guest','active','trial','failure']){
   status=mode;
   for(const path of core){
    await page.goto(origin+path);
    await page.waitForFunction(()=>!!document.getElementById('kc-plus-identity'));
    const entitled=['active','trial'].includes(mode);
    if(entitled)await page.locator('#kc-plus-identity').waitFor({state:'visible'});
    else await page.locator('#kc-plus-identity').waitFor({state:'hidden'});
    assert.equal(await page.locator('.cx-main-nav a[href="/plus-account.html#login"]').isVisible(),!entitled,path);
    assert.equal(await page.locator('.cx-main-nav a[href="/member-welcome.html#membership-state"]').isVisible(),entitled,path);
    const states=await page.locator('.cx-guest-action').evaluateAll(e=>e.every(a=>!a.getClientRects().length));
    assert.equal(states,entitled,path+' guest-only actions');
    const members=await page.locator('.cx-member-action').evaluateAll(e=>e.every(a=>a.getClientRects().length>0));
    assert.equal(members,entitled,path+' verified-only actions');
    if(entitled)assert.doesNotMatch(await page.locator('main').innerText(),/\$8\.99|\$89\.99|Discover membership|Discover PLUS/);
    else assert.equal(await page.locator('main a[href="/plus-account.html#register"]').isVisible(),true,path);
    if(path==='/'){assert.equal(await page.locator('main .products .product:visible').count(),4);assert.equal(await page.locator('.cx-hero a[href="/discover-plus.html#trial-information"]').isVisible(),!entitled);assert.equal(await page.locator('.cx-hero a[href="/daily-practice.html"]:visible').count(),1);}
    else{
     assert.equal(await page.locator('main .products .product[href="/wellbeing/member-hub.html"]').isVisible(),entitled,path+' direct member wellbeing card');
     assert.equal(await page.locator('main .products .product[href="/wellbeing-start.html"]').isVisible(),!entitled,path+' guest wellbeing card');
    }
    if(path==='/discover-plus.html'){
     assert.equal(await page.locator('#trial-information').isVisible(),!entitled);assert.equal(await page.locator('#cx-trial-available-link').count(),0);
     assert.equal(await page.locator('.cx-complete-list [data-plus-benefit]:visible').count(),7);
     assert.equal(await page.locator('.cx-life-moments .cx-life-card:visible').count(),3);
     await page.waitForFunction(()=>Array.from(document.querySelectorAll('.cx-life-moments .cx-life-card:not([hidden]) img')).filter(img=>img.getClientRects().length).every(img=>img.complete&&img.naturalWidth>0),{},{timeout:15000});
     await page.locator('.cx-life-moments .cx-life-card:visible img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
     for(const plan of ['monthly','annual'])assert.equal(await page.locator('main a[href="/plus-checkout.html?plan='+plan+'"]').isVisible(),!entitled);
     assert.equal(await page.locator('.cx-free-value').isVisible(),true);
     assert.equal(await page.locator('.cx-life-moments a[href="/wellbeing/member-hub.html#guided-journeys"]').isVisible(),entitled);
     assert.equal(await page.locator('.cx-life-moments a[href="/daily-practice.html#moment-4"]').isVisible(),!entitled);
     const hero=await page.locator('.cx-plus-hero').boundingBox();
     assert.ok(hero&&hero.x>=0&&hero.x+hero.width<=width+1,path+' hero overflow');
     if(!entitled){const price=await page.locator('.cx-plus-hero-price').boundingBox();const trial=await page.locator('.cx-plus-hero a[href="#trial-information"]').boundingBox();assert.ok(price&&trial&&price.y+price.height<844&&trial.y+trial.height<844,path+' offer and trial must be visible before the fold');}
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path+' horizontal overflow at '+width);
    await checkDock(path);
    if(width===393&&['guest','active'].includes(mode)){await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:'cx-qa-artifacts/premium-'+mode+'-'+(path==='/'?'home':path.slice(1,-5))+'.png',fullPage:true,animations:'disabled'});}
    if([320,1440].includes(width)&&['guest','active'].includes(mode)&&['/','/discover-plus.html'].includes(path)){await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:'cx-qa-artifacts/value-'+width+'-'+mode+'-'+(path==='/'?'home':'plus')+'.png',fullPage:true,animations:'disabled'});}
   }
  }
  if([320,393,430].includes(width)){status='active';for(const path of productRoutes){await page.goto(origin+path);await checkDock(path);}}
  if([320,393,1440].includes(width)){
   status='guest';await page.goto(origin+'/daily-practice.html');await checkDock('/daily-practice.html');assert.equal(await page.locator('details.cx-practice-moment').count(),7);assert.equal(await page.locator('#moment-1').evaluate(e=>e.open),true);await page.locator('.cx-practice-index a[href="#moment-5"]').click();assert.equal(await page.locator('#moment-5').evaluate(e=>e.open),true);assert.equal(await page.locator('#moment-5 .cx-moment-content').isVisible(),true);await page.locator('#moment-5 a[href="#moment-6"]').click();assert.equal(await page.locator('#moment-6').evaluate(e=>e.open),true);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(width===393){await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:'cx-qa-artifacts/practice-guest-393.png',fullPage:true,animations:'disabled'});}
   status='guest';await page.goto(origin+'/');await page.locator('.cx-rhythm-links a[href="/daily-practice.html#moment-3"]').click();assert.ok(page.url().endsWith('/daily-practice.html#moment-3'));assert.equal(await page.locator('#moment-3').evaluate(e=>e.open),true);
   for(const plan of ['monthly','annual']){await page.goto(origin+'/discover-plus.html');await page.locator('main a[href="/plus-checkout.html?plan='+plan+'"]').click();assert.ok(page.url().endsWith('/plus-checkout.html?plan='+plan));await page.waitForLoadState('networkidle');assert.ok(await page.locator('#checkout-submit').isDisabled());assert.equal(await page.locator('form[action^="https://"]').count(),0);}
   for(const mode of ['eligible','bad_contract','failure','not_available']){
    trialMode=mode;const response=page.waitForResponse(r=>r.url().endsWith('/api/member/complimentary-trial'));
    await page.goto(origin+'/discover-plus.html?qa='+mode+'#trial-information');await response;
    const hero=page.locator('.cx-plus-hero [data-complimentary-offer]'),note=page.locator('.cx-plus-hero [data-complimentary-note]');
    await page.waitForFunction(expected=>document.querySelector('.cx-plus-hero [data-complimentary-offer]')?.getAttribute('href')===expected,mode==='eligible'?'/complimentary-pass.html':'#trial-information');
    assert.equal(await note.isVisible(),mode==='eligible');
    assert.equal(await hero.getAttribute('href'),mode==='eligible'?'/complimentary-pass.html':'#trial-information');
    assert.equal(await page.locator('a[href="/trial-checkout.html"]').count(),0);
    await page.evaluate(()=>window.dispatchEvent(new Event('offline')));
    assert.equal(await note.isVisible(),false);assert.equal(await hero.getAttribute('href'),'#trial-information');
   }
   trialMode='not_available';
  }
  status='active';await page.goto(origin+'/');await page.locator('#kc-plus-identity').waitFor({state:'visible'});await page.evaluate(()=>window.dispatchEvent(new Event('offline')));await page.locator('#kc-plus-identity').waitFor({state:'hidden'});assert.equal(await page.locator('main .cx-member-action:visible').count(),0);
  console.log('PASS '+width+'px: five same-row tabs, guest/PLUS/trial/error states, preserved content and safe-area layout');
  await context.close();
 }
}finally{await browser.close();}
