// Real page markup/styles, intercepted authenticated status. No real user data.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const root=new URL('../',import.meta.url),origin='https://kindelora.pages.dev';
const read=p=>readFileSync(new URL(p,root));
const pages=['member-welcome.html','index.html','discover-products.html','discover-plus.html','experience-centre-preview.html','welcome.html','affirmation-library.html','motivational-monday.html','wellbeing/member-hub.html','wellbeing/private-player.html','plus-account.html'];
for(const p of pages){const html=read(p).toString();assert.equal((html.match(/verified-plus-identity\.js/g)||[]).length,1);assert.equal((html.match(/verified-plus-identity\.css/g)||[]).length,1);}
const browser=await chromium.launch({headless:true});
try{
 for(const width of [320,393,768,1440]){
  const context=await browser.newContext({viewport:{width,height:800},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage();
  let mode='active',wellbeing=true,requests=0;
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin!==origin)return route.abort();
   if(u.pathname==='/api/plus/subscription'){
    assert.equal(req.method(),'GET');requests++;
    const data=mode==='guest'?{active:false,reason:'authentication_required'}:mode==='trial'?{active:true,reason:'verified_live_trial'}:mode==='free'?{active:false,reason:'not_entitled'}:mode==='failure'?{active:false,reason:'subscription_unavailable'}:{active:true,reason:'active'};
    return route.fulfill({status:mode==='guest'?401:mode==='failure'?503:200,contentType:'application/json',body:JSON.stringify(data)});
   }
   if(u.pathname==='/api/wellbeing/access')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({available:true,entitled:wellbeing})});
   if(req.resourceType()==='script'&&!['/assets/js/verified-plus-identity.js','/assets/js/home-membership.mjs'].includes(u.pathname))return route.fulfill({status:200,contentType:'text/javascript',body:''});
   if(u.pathname.startsWith('/api/'))return route.fulfill({status:503,contentType:'application/json',body:'{}'});
   const path=u.pathname.slice(1),file=new URL(path,root);
   if(!file.href.startsWith(root.href)||!existsSync(fileURLToPath(file)))return route.fulfill({status:404,body:''});
   const ext=path.split('.').pop(),type={html:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',webp:'image/webp'}[ext]||'application/octet-stream';
   return route.fulfill({status:200,contentType:type,body:read(path)});
  });
  const badge=page.locator('#kc-plus-identity');
  for(const path of pages){
   await page.goto(origin+'/'+path);await badge.waitFor({state:'visible'});
   assert.match(await badge.innerText(),/KINDELORA\s+PLUS MEMBER/);
   assert.equal(await badge.locator('a').getAttribute('href'),'/member-welcome.html#membership-state');
   assert.equal(await badge.locator('.kc-plus-medallion').count(),1);
   assert.equal(await badge.locator('#kc-plus-crown-metal stop').count(),4);
   assert.match(await badge.innerText(),/Active membership/i);
   assert.equal(await badge.locator('a').evaluate(e=>e.getBoundingClientRect().height>=44),true);
   if(path==='member-welcome.html'){
    // The existing welcome/auth script is stubbed in this isolated layout
    // suite. Reveal only its existing artwork to measure the live overlay.
    await page.evaluate(()=>document.getElementById('welcome-content').hidden=false);
    const cta=page.locator('#member-plus-benefits-link'),panel=page.locator('#plus-member-benefits');
    assert.equal(await cta.innerText(),'Explore My PLUS Benefits');
    assert.equal(await cta.getAttribute('href'),'#plus-member-benefits');
    assert.equal(await cta.getAttribute('data-verified-member'),'true');
    assert.equal(await cta.locator('svg[aria-hidden="true"]').count(),2);
    assert.equal(await cta.isVisible(),true);assert.equal(await panel.isVisible(),true);
    assert.equal(await panel.locator('a[href="/affirmation-library.html"]').count(),1);
    assert.equal(await panel.locator('a[href="/motivational-monday.html"]').count(),1);
    if(width<1024){const rect=await cta.boundingBox(),art=await page.locator('#welcome-content').boundingBox();assert.ok(rect&&art&&rect.x>=art.x&&rect.x+rect.width<=art.x+art.width&&rect.y>=art.y+.69*art.height&&rect.y+rect.height<=art.y+.79*art.height,JSON.stringify({rect,art,width}));assert.equal(await cta.evaluate(e=>getComputedStyle(e).opacity),'1');
     assert.ok(Math.abs((rect.x-art.x)/art.width-.227)<.01&&Math.abs(rect.width/art.width-.564)<.01&&Math.abs((rect.y-art.y)/art.height-.709)<.01&&Math.abs(rect.height/art.height-.058)<.01,JSON.stringify({rect,art,width}));
     const first=await page.locator('.welcome-choices>a:first-child').boundingBox();
     assert.ok(first&&first.y+first.height<rect.y&&Math.abs((first.y-art.y)/art.height-.626)<.01);
     const fit=await cta.evaluate(e=>({scroll:e.scrollWidth,client:e.clientWidth,font:getComputedStyle(e).fontSize,gap:getComputedStyle(e).gap,icons:[...e.querySelectorAll('svg')].map(i=>({width:i.getBoundingClientRect().width,display:getComputedStyle(i).display}))}));
     assert.ok(fit.scroll<=fit.client, 'welcome CTA text must fit: '+JSON.stringify({width,...fit}));
     // Center in the viewport before testing the actual clickable target.
     // scrollIntoViewIfNeeded can stop behind a sticky header; do not compare
     // stale pre-scroll geometry with post-scroll coordinates.
     await cta.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
     await cta.click({trial:true,timeout:5000});
     await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
}
   }
   if(['index.html','discover-products.html','discover-plus.html'].includes(path)){assert.equal(await page.locator('main a[href="/plus-account.html#register"]').isVisible(),false);assert.equal(await page.locator('nav[aria-label="Main navigation"]').isVisible(),true);if(width<=760){const dock=page.locator('.kc-mobile-dock');assert.equal(await dock.isVisible(),true);assert.equal(await dock.locator('a').count(),5);for(const link of await dock.locator('a').all())assert.ok((await link.boundingBox()).height>=44);}}
   const r=await badge.boundingBox();assert.ok(r&&r.width<=width&&r.x>=-1&&r.y>=-1&&r.y<150,JSON.stringify({path,width,r}));
   assert.equal(await page.evaluate(()=>document.querySelector('#kc-plus-identity').scrollWidth<=document.querySelector('#kc-plus-identity').clientWidth),true);
   if(path==='experience-centre-preview.html'){
    await page.waitForFunction(()=>document.querySelector('#wellbeing-showcase')?.dataset.verifiedWellbeing==='true');
    assert.equal(await page.locator('#wb-hero-explore').isVisible(),false);
    assert.equal(await page.locator('#wb-art-cta').getAttribute('href'),'/wellbeing/member-hub.html');
    assert.match(await page.locator('#wb-art-cta').innerText(),/Enter My Wellbeing Hub/);
    assert.match(await page.locator('body>header').evaluate(e=>getComputedStyle(e).backgroundImage),/linear-gradient/);
    const signature=page.locator('.wb-member-signature');
    assert.equal(await signature.isVisible(),true);
    assert.match(await signature.innerText(),/KINDELORA has absolutely got you!/);
    assert.equal(await signature.evaluate(e=>getComputedStyle(e,'::before').height),'1px');
    const hero=page.locator('.wb-hero-native'),photo=page.locator('.wb-hero-photo'),cta=page.locator('#wb-art-cta');
    assert.equal(await hero.evaluate(e=>e.scrollWidth<=e.clientWidth),true);
    assert.equal(await cta.evaluate(e=>e.scrollWidth<=e.clientWidth),true,'home CTA text must fit');
    await cta.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
    await cta.click({trial:true,timeout:5000});
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    if(width>760){
     assert.equal(await photo.evaluate(e=>getComputedStyle(e).position),'absolute');
     assert.match(await hero.evaluate(e=>getComputedStyle(e,'::after').backgroundImage),/linear-gradient/);
    }
    if(width<760){
     const dock=page.locator('.kc-mobile-dock');
     assert.equal(await dock.isVisible(),true);
     assert.match(await dock.evaluate(e=>getComputedStyle(e).backgroundImage),/linear-gradient/);
     assert.ok((await badge.locator('a').boundingBox()).height<=72);
     assert.equal(await dock.locator('a').count(),5);
     assert.equal(await page.locator('.kc-context-shortcuts [data-kc-favourites]').count(),1);
     for(const link of await dock.locator('a').all())assert.ok((await link.boundingBox()).height>=44);
     const menu=page.locator('#mobile-nav>summary');assert.ok((await menu.boundingBox()).height>=44);
     await menu.click();assert.equal(await page.locator('.mobile-nav-panel').isVisible(),true);await menu.click();
    }
    wellbeing=false;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await page.waitForFunction(()=>document.querySelector('#wellbeing-showcase')?.dataset.verifiedWellbeing==='false');
    assert.equal(await page.locator('#wb-hero-explore').isVisible(),true);
    assert.equal(await page.locator('#wb-art-cta').getAttribute('href'),'/#plus-checkout-panel');
    assert.equal(await signature.isVisible(),false);
    assert.notEqual(await photo.evaluate(e=>getComputedStyle(e).position),'absolute');
    wellbeing=true;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await page.waitForFunction(()=>document.querySelector('#wellbeing-showcase')?.dataset.verifiedWellbeing==='true');
   }
   if(path==='index.html'||path==='experience-centre-preview.html'||path==='motivational-monday.html'){
    await page.evaluate(()=>scrollTo(0,600));await page.waitForFunction(()=>window.scrollY>100);
    const p=await badge.boundingBox();assert.ok(p&&p.y>=-1&&p.y<=2,JSON.stringify({path,width,p}));
   }
  }
  mode='guest';wellbeing=false;await page.goto(origin+'/experience-centre-preview.html');
  await page.waitForFunction(()=>document.querySelector('#wellbeing-showcase')?.dataset.verifiedWellbeing==='false');
  assert.equal(await badge.isVisible(),false);assert.equal(await page.locator('.wb-member-signature').isVisible(),false);assert.equal(await page.locator('#wb-hero-explore').isVisible(),true);
  assert.equal(await page.locator('#wb-art-cta').getAttribute('href'),'/#plus-checkout-panel');
  assert.equal(await page.locator('body').evaluate(e=>e.classList.contains('kc-plus-visible')),false);
  if(width<=760)assert.equal(await page.locator('.kc-mobile-dock').evaluate(e=>getComputedStyle(e).backgroundImage),'none');
  for(const path of ['index.html','discover-products.html','discover-plus.html']){await page.goto(origin+'/'+path);await page.waitForFunction(()=>!!document.getElementById('kc-plus-identity'));assert.equal(await badge.isVisible(),false);assert.equal(await page.locator('main a[href="/plus-account.html#register"]').isVisible(),true);}
  wellbeing=true;mode='trial';await page.goto(origin+'/member-welcome.html');await badge.waitFor({state:'visible'});assert.match(await badge.innerText(),/PLUS TRIAL/);assert.match(await badge.innerText(),/Trial active/i);
  mode='failure';await page.evaluate(()=>window.dispatchEvent(new Event('online')));await badge.waitFor({state:'hidden'});
  assert.equal(await page.locator('#plus-member-benefits').isVisible(),false);
  assert.equal(await page.locator('#member-plus-benefits-link').getAttribute('href'),'/plus-checkout.html');
  for(const status of ['free','guest']){
   mode=status;await page.goto(origin+'/member-welcome.html');await page.waitForFunction(()=>!!document.getElementById('kc-plus-identity'));await page.waitForTimeout(100);assert.equal(await badge.isVisible(),false);assert.equal(await page.locator('#plus-member-benefits').isVisible(),false);assert.equal(await page.locator('#member-plus-benefits-link').getAttribute('href'),'/plus-checkout.html');
  }
  mode='active';await page.goto(origin+'/member-welcome.html');await badge.waitFor({state:'visible'});
  await page.evaluate(()=>document.getElementById('signout').dispatchEvent(new MouseEvent('click',{bubbles:true})));await badge.waitFor({state:'hidden'});
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));assert.equal(await badge.isVisible(),false);
  await page.goto(origin+'/member-welcome.html');await badge.waitFor({state:'visible'});await page.evaluate(()=>window.dispatchEvent(new Event('offline')));await badge.waitFor({state:'hidden'});
  assert.ok(requests>=pages.length);
  console.log('PASS '+width+'px: all 11 pages; verified PLUS, trial, guest, free, unavailable, sign-out, offline, sticky navigation, cinematic medallion and verified benefits');
  await context.close();
 }
}finally{await browser.close();}
