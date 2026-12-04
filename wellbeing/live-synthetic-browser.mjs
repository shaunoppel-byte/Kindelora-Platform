// Real HTTPS Preview, synthetic fixture only; no installed-device claim.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {verify} from './authenticated-release-probe.mjs';
const origin=process.env.QA_PREVIEW_ORIGIN,plus=process.env.QA_PLUS_TOKEN,free=process.env.QA_FREE_TOKEN;
const digest=process.env.QA_AUDIO_SHA256,pw=process.env.WELLBEING_PLAYWRIGHT_MODULE;
assert.match(origin||'',/^https:\/\/[a-z0-9-]+\.kindelora\.pages\.dev$/);
assert.match(plus||'',/^[a-f0-9]{64}$/);assert.match(free||'',/^[a-f0-9]{64}$/);
assert.match(digest||'',/^[a-f0-9]{64}$/);
const id='soundscapes-15';
const {chromium}=await import(pathToFileURL(pw).href);
let browser;
try{
 const result=await verify({base:origin,allowedOrigin:origin,id,plusCookie:'kindelora_session='+plus,freeCookie:'kindelora_session='+free,expectedSha256:digest});
 assert.equal(result.exactMasterVerified,true);
 console.log('PASS: live Preview anonymous/free denial, PLUS access, exact audio digest and range');
 browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 for(const [name,viewport] of [['desktop',{width:1280,height:900}],['mobile viewport',{width:390,height:844}]]){
  const context=await browser.newContext({viewport,userAgent:'KINDELORA-QA/1.0 (+https://kindelora.pages.dev)',serviceWorkers:'allow'});
  try{
   const page=await context.newPage();
   const url=origin+'/wellbeing/private-player?session='+id;
   for(const token of [null,free]){
    await context.clearCookies();
    if(token)await context.addCookies([{name:'kindelora_session',value:token,url:origin,httpOnly:true,secure:true}]);
    await page.goto(url);assert.equal(new URL(page.url()).origin,origin);
    await page.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('not available'));
    assert.equal(await page.locator('#player').isVisible(),false);
   }
   await context.clearCookies();
   await context.addCookies([{name:'kindelora_session',value:plus,url:origin,httpOnly:true,secure:true}]);
   await page.goto(url);assert.equal(new URL(page.url()).origin,origin);
   await page.waitForFunction(()=>!document.querySelector('#player')?.hidden);
   assert.match(await page.locator('#title').textContent(),/QA synthetic fixture/);
   await page.locator('#player').evaluate(a=>a.play());
   await page.waitForFunction(()=>document.querySelector('#player').currentTime>0.3);
   await page.locator('#player').evaluate(a=>a.pause());
   assert.equal(await page.locator('#player').evaluate(a=>a.paused),true);
   assert.ok(Math.abs(await page.locator('#player').evaluate(a=>a.duration)-30)<0.5);
   await page.locator('#player').evaluate(a=>{a.currentTime=10;});
   await page.waitForFunction(()=>{const a=document.querySelector('#player');return !a.seeking&&Math.abs(a.currentTime-10)<1;});
   await page.locator('#player').evaluate(a=>a.play());
   await page.waitForFunction(()=>document.querySelector('#player').currentTime>10.3);
   await page.locator('#stop').click();assert.equal(await page.locator('#player').isVisible(),false);
   await page.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;});
   await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
   await page.waitForFunction(()=>!document.querySelector('#player')?.hidden);
   await page.locator('#player').evaluate(a=>a.play());
   await page.waitForFunction(()=>document.querySelector('#player').currentTime>0.3);
   assert.equal(await page.evaluate(async()=>{for(const k of await caches.keys())for(const r of await (await caches.open(k)).keys())if(new URL(r.url).pathname.startsWith('/api/wellbeing/'))return true;return false;}),false);
   await page.locator('#stop').click();
   console.log('PASS: live Preview '+name+' synthetic playback, pause, seek, resume, stop and private cache exclusion');
  }finally{await context.close();}
 }
}catch{
 console.error('BLOCKED: live synthetic playback check failed; no session credentials logged');process.exitCode=1;
}finally{if(browser)await browser.close();}
