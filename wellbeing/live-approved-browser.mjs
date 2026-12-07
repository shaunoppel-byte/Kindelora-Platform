// Real HTTPS Preview, approved six exact masters, synthetic members only; no installed-device claim.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {verifyCombined,verifyFirstExpansion,firstExpansionPins,verifySecondExpansion,secondExpansionPins,verifyThirdExpansion,thirdExpansionPins,verifyFourthExpansion,fourthExpansionPins,verifyFifthExpansion,fifthExpansionPins} from './authenticated-release-probe.mjs';
import {finalDrafts} from './final-draft-register.mjs';
const origin=process.env.QA_PREVIEW_ORIGIN,plus=process.env.QA_PLUS_TOKEN,free=process.env.QA_FREE_TOKEN;
const pw=process.env.WELLBEING_PLAYWRIGHT_MODULE;
const production=process.env.QA_PRODUCTION_READ_ONLY==='true';
if(production)assert.equal(origin,'https://kindelora.pages.dev');else assert.match(origin||'',/^https:\/\/[a-z0-9-]+\.kindelora\.pages\.dev$/);
assert.match(plus||'',/^[a-f0-9]{64}$/);assert.match(free||'',/^[a-f0-9]{64}$/);

const {chromium}=await import(pathToFileURL(pw).href);
let browser;
try{
 const expansion=process.env.QA_FIRST_EXPANSION==='true';
 const second=process.env.QA_SECOND_EXPANSION==='true';
 const fourth=process.env.QA_FOURTH_EXPANSION==='true';
 const third=process.env.QA_THIRD_EXPANSION==='true';
 const fifth=process.env.QA_FIFTH_EXPANSION==='true';
 const pins=fifth?await fifthExpansionPins():fourth?await fourthExpansionPins():third?await thirdExpansionPins():second?await secondExpansionPins():expansion?await firstExpansionPins():finalDrafts;
 const verifyRelease=fifth?verifyFifthExpansion:fourth?verifyFourthExpansion:third?verifyThirdExpansion:second?verifySecondExpansion:expansion?verifyFirstExpansion:verifyCombined;
 const result=await verifyRelease({base:origin,allowedOrigin:origin,plusCookie:'kindelora_session='+plus,freeCookie:'kindelora_session='+free});
 assert.equal(result.sessions.length,pins.length);
 assert.ok(result.sessions.every(r=>r.exactMasterVerified));
 console.log('PASS: '+pins.length+' approved masters live release anonymous/free denial, PLUS access, exact audio digest and range');
 browser=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 for(const [name,viewport] of [['desktop',{width:1280,height:900}],['mobile viewport',{width:390,height:844}]]){
  const context=await browser.newContext({viewport,userAgent:'KINDELORA-QA/1.0 (+https://kindelora.pages.dev)',serviceWorkers:'allow'});
  try{
   const page=await context.newPage();
   page.setDefaultTimeout(20000);
   page.setDefaultNavigationTimeout(30000);
   for(const pin of pins){
   const url=origin+'/wellbeing/private-player?session='+pin.id;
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
   assert.equal(await page.locator('#title').textContent(),pin.title);
   await page.locator('#player').evaluate(a=>a.play());
   await page.waitForFunction(()=>document.querySelector('#player').currentTime>0.3);
   await page.locator('#player').evaluate(a=>a.pause());
   assert.equal(await page.locator('#player').evaluate(a=>a.paused),true);
   assert.ok(Math.abs(await page.locator('#player').evaluate(a=>a.duration)-pin.duration)<0.5);
   await page.locator('#player').evaluate(a=>{a.currentTime=10;});
   await page.waitForFunction(()=>{const a=document.querySelector('#player');return !a.seeking&&Math.abs(a.currentTime-10)<1;});
   await page.locator('#player').evaluate(a=>a.play());
   await page.waitForFunction(()=>document.querySelector('#player').currentTime>10.3);
   await page.locator('#stop').click();assert.equal(await page.locator('#player').isVisible(),false);
   await page.evaluate(async()=>{let timer;try{await Promise.race([(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;})(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Service worker installation deadline')),20000);})]);}finally{clearTimeout(timer);}});
   await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
   await page.waitForFunction(()=>!document.querySelector('#player')?.hidden);
   await page.locator('#player').evaluate(a=>a.play());
   await page.waitForFunction(()=>document.querySelector('#player').currentTime>0.3);
   assert.equal(await page.evaluate(async()=>{for(const k of await caches.keys())for(const r of await (await caches.open(k)).keys())if(new URL(r.url).pathname.startsWith('/api/wellbeing/'))return true;return false;}),false);
   await page.locator('#stop').click();
   console.log('PASS: live release '+name+' '+pin.id+' approved playback, pause, seek, resume, stop and private cache exclusion');
   }
  }finally{await context.close();}
 }
}catch{
 console.error('BLOCKED: live approved playback check failed; no session credentials logged');process.exitCode=1;
}finally{if(browser)await browser.close();}
