// Local-only multi-viewport browser QA using synthetic HTTP fixtures.
// Run with an installed Playwright/Chromium, e.g. BROWSER_BIN=/usr/bin/chromium node ops/member-greeting-browser-qa.mjs.
// No external requests, accounts, payment provider, production API or data writes.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const root=resolve(new URL('..',import.meta.url).pathname);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png'};
const server=createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://local').pathname);
  const path=resolve(root,'.'+pathname,pathname.endsWith('/')?'index.html':'');
  if(!path.startsWith(root+sep))throw Error('invalid path');
  const data=await readFile(path);
  res.writeHead(200,{'content-type':mime[extname(path)]||'application/octet-stream','cache-control':'no-store'});
  res.end(data);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined,args:['--no-sandbox']});
const widths=[320,360,390,393,412,430,768,1440];
const report=[];
const out=process.env.SCREENSHOT_DIR||'cx-qa-artifacts/member-greeting';
if(out)await mkdir(out,{recursive:true});
try{
 for(const width of widths){
  const viewport={width,height:width>=1024?900:820};
  const page=await browser.newPage({viewport,deviceScaleFactor:1,reducedMotion:'reduce'});
  let signedOut=false,preferred=width===320?'M'.repeat(40):width===1440?'Michael':width===390?null:'Lisa';
  let posts=0;
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==url)return route.abort();
   if(!u.pathname.startsWith('/api/'))return route.continue();
   const send=(status,body)=>route.fulfill({status,contentType:'application/json',headers:{'cache-control':'no-store'},body:JSON.stringify(body)});
   if(u.pathname==='/api/member/me')return send(signedOut?401:200,{authenticated:!signedOut,member:{id:'browser-fixture'}});
   if(u.pathname==='/api/member/preferences')return send(signedOut?401:200,{preferred_name:preferred});
   if(u.pathname==='/api/member/entitlement')return send(signedOut?401:200,{authenticated:!signedOut,plus:!signedOut,reason:'complimentary_trial'});
   if(u.pathname==='/api/plus/subscription')return send(200,{active:!signedOut,reason:'complimentary_trial',expiresAtMs:Date.now()+604800000});
   if(u.pathname==='/api/wellbeing/access')return send(200,{available:!signedOut,entitled:!signedOut});
   if(u.pathname==='/api/member/logout'){
    assert.equal(route.request().method(),'POST');posts++;signedOut=true;return send(200,{ok:true});
   }
   return send(404,{});
  });
  await page.goto(url+'/member-welcome.html');
  await page.locator('#member-name').waitFor({state:'visible'});
  await page.locator('#membership-state').filter({hasText:'complimentary PLUS trial is active'}).waitFor();
  await page.waitForFunction(()=>document.querySelector('#member-plus-benefits-link')?.getAttribute('href')==='#plus-member-benefits');
  const expected=preferred||'KINDELORA';
  assert.equal(await page.locator('#member-name').textContent(),expected);
  assert.equal(await page.locator('#welcome-greeting').textContent(),preferred?'Welcome back,':'Welcome to');
  const metrics=await page.evaluate(()=>{
   const h=document.querySelector('#member-name'),name=getComputedStyle(h),heading=getComputedStyle(h.parentElement),rect=h.getBoundingClientRect(),art=getComputedStyle(document.querySelector('.approved-artwork'));
   const stage=getComputedStyle(document.querySelector('.welcome-stage')),artRect=document.querySelector('.approved-artwork').getBoundingClientRect();
   const actions=[...document.querySelectorAll('.welcome-choices a')].map(a=>({width:a.getBoundingClientRect().width,height:a.getBoundingClientRect().height,opacity:getComputedStyle(a).opacity,href:a.getAttribute('href')}));
   return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,headingWidth:rect.width,headingHeight:rect.height,clip:heading.clipPath,visibility:name.visibility,opacity:name.opacity,actions,background:art.backgroundImage,artWidth:artRect.width,artHeight:artRect.height,artDisplay:art.display,stageBackground:stage.backgroundImage};
  });
  assert.equal(metrics.scrollWidth,width,'welcome horizontal overflow '+width);
  assert.ok(metrics.headingWidth>30&&metrics.headingHeight>24&&metrics.clip==='none'&&metrics.visibility==='visible'&&metrics.opacity==='1','live heading must be visible');
  assert.ok(metrics.actions.every(x=>x.width>=44&&x.height>=44&&x.opacity==='1'),'real visible welcome action targets '+width);
  assert.ok(!metrics.background.includes('file_000000006170820e8fbfcee5327aa110.png'));
  if(width<1024){
   assert.match(metrics.background,/Golden%20Halo%20Over%20Misty%20Blossom%20Mountains-1/);
   assert.ok(metrics.artDisplay!=='none'&&metrics.artWidth>=Math.min(width-8,700)&&metrics.artHeight>=140,'approved welcome artwork remains prominent on mobile '+width);
   assert.doesNotMatch(metrics.background,/linear-gradient/,'do not obscure mobile artwork with an overlay');
  }else{
   assert.match(metrics.stageBackground,/Golden%20Halo%20Over%20Misty%20Blossom%20Mountains-1/);
   assert.match(metrics.stageBackground,/rgba\(24,\s*8,\s*32,\s*0\.76\)/,'desktop contrast gradient remains restrained');
  }
  assert.equal(await page.locator('#member-plus-benefits-link').getAttribute('href'),'#plus-member-benefits','trial recognition must preserve benefits link');
  if(out)await page.screenshot({path:resolve(out,'welcome-'+width+'.png'),fullPage:true});
  await page.locator('#signout').click();
  await page.waitForURL('**/member-farewell.html');
  await page.locator('#signout-state').filter({hasText:'signed out securely'}).waitFor();
  assert.equal(await page.locator('#farewell-name').textContent(),preferred?', '+preferred:'');
  assert.equal(posts,1);
  const farewell=await page.evaluate(()=>{
   const title=document.querySelector('#farewell-title'),links=[...document.querySelectorAll('.farewell-links a')].map(a=>({width:a.getBoundingClientRect().width,height:a.getBoundingClientRect().height}));
   const art=document.querySelector('.farewell-artwork'),artRect=art.getBoundingClientRect(),artStyle=getComputedStyle(art),shell=getComputedStyle(document.querySelector('.shell'));
   return {scrollWidth:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,headingWidth:title.getBoundingClientRect().width,links,artWidth:artRect.width,artHeight:artRect.height,artDisplay:artStyle.display,artBackground:artStyle.backgroundImage,background:shell.backgroundImage};
  });
  assert.equal(farewell.scrollWidth,width,'farewell horizontal overflow '+width);
  assert.ok(farewell.links.every(x=>x.width>=44&&x.height>=44),'farewell action targets');
  if(width<1024){
   assert.ok(farewell.artDisplay!=='none'&&farewell.artWidth>=width-8&&farewell.artHeight>=140,'approved farewell artwork remains prominent on mobile '+width);
   assert.match(farewell.artBackground,/Cherry%20Blossom%20Mountain%20Sunrise-2\.png/,'mobile farewell uses original approved artwork');
  }else{
   assert.match(farewell.background,/Cherry%20Blossom%20Mountain%20Sunrise-2\.png/,'desktop farewell uses original approved artwork');
   assert.equal(farewell.artDisplay,'none','use the full-bleed desktop farewell composition');
  }
  if(out)await page.screenshot({path:resolve(out,'farewell-'+width+'.png'),fullPage:true});
  await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
  assert.equal(await page.locator('#farewell-name').textContent(),'','name must clear on cache/navigation hide');
  report.push({width,welcomeHeight:metrics.height,farewellHeight:farewell.height,verifiedGreeting:true,trialAccess:true,logoutConfirmed:true});
  await page.close();
 }
 // Exercise both private member routes from the real service-worker-controlled PWA origin.
 const pwa=await browser.newContext({viewport:{width:393,height:844},serviceWorkers:'allow'});
 try{
  const page=await pwa.newPage();let signedOut=false;
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==url)return route.abort();
   if(!u.pathname.startsWith('/api/'))return route.continue();
   const send=(status,body)=>route.fulfill({status,contentType:'application/json',headers:{'cache-control':'no-store'},body:JSON.stringify(body)});
   if(u.pathname==='/api/member/me')return send(signedOut?401:200,{authenticated:!signedOut,member:{id:'pwa-fixture'}});
   if(u.pathname==='/api/member/preferences')return send(signedOut?401:200,{preferred_name:'Sam'});
   if(u.pathname==='/api/member/entitlement')return send(signedOut?401:200,{authenticated:!signedOut,plus:!signedOut,reason:'complimentary_trial'});
   if(u.pathname==='/api/member/logout'){
    assert.equal(route.request().method(),'POST');signedOut=true;return send(200,{ok:true});
   }
   return send(404,{});
  });
  await page.goto(url+'/');
  const install=await page.evaluate(async()=>{
   const registration=await navigator.serviceWorker.ready;
   const manifest=await(await fetch('/manifest.webmanifest')).json();
   return {scope:registration.scope,display:manifest.display};
  });
  assert.equal(install.scope,url+'/','PWA service worker must control the app scope');
  assert.equal(install.display,'standalone','PWA must remain installable as a standalone app');
  await page.goto(url+'/member-welcome.html');
  await page.locator('#member-name').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>!!navigator.serviceWorker.controller),true,'welcome must run within the installed-app service worker scope');
  assert.equal(await page.locator('#member-name').textContent(),'Sam');
  assert.match(await page.locator('#membership-state').textContent(),/complimentary PLUS trial is active/);
  await page.locator('#signout').click();
  await page.waitForURL('**/member-farewell.html');
  await page.locator('#signout-state').filter({hasText:'signed out securely'}).waitFor();
  assert.equal(await page.locator('#farewell-name').textContent(),', Sam');
  assert.equal(await page.evaluate(()=>!!navigator.serviceWorker.controller),true,'farewell must remain within the installed-app service worker scope');
  console.log('PASS: standalone-installable PWA service worker, personalised welcome, card-free trial and confirmed farewell logout (synthetic identity)');
 }finally{await pwa.close();}
 // Render the actual rich verification email with a synthetic token. Intercept
 // the delivery request and logo locally; do not send an email or contact Resend.
 const source=await readFile(resolve(root,'functions/_lib/member-verification-delivery.js'),'utf8');
 const {sendRegistrationVerification}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 const savedFetch=globalThis.fetch;
 let payload;
 const fakeToken='b'.repeat(64),verifyURL='https://kindelora.pages.dev/plus-account.html?verify='+fakeToken;
 try{
  globalThis.fetch=async(endpoint,options)=>{
   assert.equal(endpoint,'https://api.resend.com/emails');
   payload=JSON.parse(options.body);return {ok:true,json:async()=>({id:'synthetic-preview'})};
  };
  await sendRegistrationVerification({PUBLIC_REGISTRATION_ENABLED:'true',RESEND_API_KEY:'re_fixture',REGISTRATION_FROM_EMAIL:'KINDELORA <verify@example.com>'},{email:'fixture@example.com',token:fakeToken,origin:'https://kindelora.pages.dev'});
 }finally{globalThis.fetch=savedFetch;}
 for(const width of [320,393,560,1440]){
  const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1});
  await page.route('**/*',async route=>{
   if(route.request().url()==='https://kindelora.pages.dev/assets/email/kindelora-brand-mark.png')return route.fulfill({status:200,contentType:'image/png',body:await readFile(resolve(root,'assets/email/kindelora-brand-mark.png'))});
   return route.abort();
  });
  await page.setContent(payload.html,{waitUntil:'load'});
  const button=page.getByRole('link',{name:'Verify My Email'});
  assert.equal(await button.getAttribute('href'),verifyURL);
  assert.equal(await page.getByRole('link',{name:'this secure verification link'}).getAttribute('href'),verifyURL);
  assert.ok((await button.boundingBox()).height>=44);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,'email horizontal overflow '+width);
  assert.ok(await page.getByAltText('KINDELORA logo').evaluate(img=>img.complete&&img.naturalWidth===128));
  assert.equal(await page.getByRole('heading',{name:'Welcome to KINDELORA.'}).isVisible(),true);
  assert.ok(payload.text.includes(verifyURL));
  if(out)await page.screenshot({path:resolve(out,'verification-email-'+width+'.png'),fullPage:true});
  await page.close();
 }
 console.log('PASS: four-width verification email render, first-party logo, safe button/link, text fallback; no email sent');
 console.log(JSON.stringify(report,null,2));
 console.log('PASS: eight-width actual Chromium welcome, trial recognition, dynamic farewell and privacy lifecycle (synthetic fixtures)');
}finally{await browser.close();server.close();}
