// Genuine installed desktop PWA. No app-mode flags, viewport substitute or mobile device claim.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {finalDrafts} from './final-draft-register.mjs';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const origin=process.env.QA_PREVIEW_ORIGIN,plus=process.env.QA_PLUS_TOKEN,free=process.env.QA_FREE_TOKEN;
assert.match(origin||'',/^https:\/\/[a-z0-9-]+\.kindelora\.pages\.dev$/);
const preflight=process.env.QA_PWA_PREFLIGHT==='true';
if(!preflight){assert.match(plus||'',/^[a-f0-9]{64}$/);assert.match(free||'',/^[a-f0-9]{64}$/);}
const {chromium}=await import(pathToFileURL(process.env.WELLBEING_PLAYWRIGHT_MODULE).href);
const profile=await mkdtemp(join(tmpdir(),'kin-installed-pwa-'));
let chrome,browser,cdp,pageCdp,pwaCdp,installed=false,stage='startup';
const manifestId=origin+'/';
try{
 chrome=spawn(process.env.WELLBEING_CHROME_BINARY||'google-chrome',['--user-data-dir='+profile,'--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--enable-devtools-pwa-handler','--no-first-run','--no-default-browser-check','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--user-agent=KINDELORA-QA/1.0 (+https://kindelora.pages.dev)','about:blank'],{stdio:'ignore'});
 chrome.on('error',()=>{});
 let port;
 for(let i=0;i<60;i++){try{port=Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);if(port>0)break;}catch{}await delay(500);}
 assert.ok(port>0,'Chrome debug port unavailable');
 browser=await chromium.connectOverCDP('http://127.0.0.1:'+port);
 cdp=await browser.newBrowserCDPSession();
 const context=browser.contexts()[0];assert.ok(context);
 const tab=context.pages()[0]||await context.newPage();
 stage='homepage navigation';
 const response=await tab.goto(origin+'/',{waitUntil:'domcontentloaded'});
 assert.equal(new URL(tab.url()).origin,origin);assert.equal(response?.status(),200);
 console.log('PASS: Chrome exact Preview homepage HTTP 200');
 stage='manifest link discovery';
 await tab.locator('link[rel~="manifest"]').waitFor({state:'attached',timeout:15000});
 const href=await tab.locator('link[rel~="manifest"]').first().getAttribute('href');
 assert.equal(new URL(href,origin).href,origin+'/manifest.webmanifest');
 stage='manifest retrieval';
 const manifestResponse=await context.request.get(origin+'/manifest.webmanifest',{headers:{'Cache-Control':'no-store','User-Agent':'KINDELORA-QA/1.0 (+https://kindelora.pages.dev)'},maxRedirects:0});
 assert.equal(manifestResponse.status(),200);
 const manifest=await manifestResponse.json();
 stage='manifest contract';
 assert.equal(new URL(manifest.id||manifest.start_url,origin).href,manifestId);
 assert.equal(manifest.display,'standalone');assert.equal(new URL(manifest.scope,origin).href,manifestId);
 console.log('PASS: exact standalone manifest validated');
 stage='Chrome native manifest discovery';
 pageCdp=await context.newCDPSession(tab);
 const native=await pageCdp.send('Page.getAppManifest');
 assert.equal(new URL(native.url).href,origin+'/manifest.webmanifest');
 const manifestErrors=(native.errors||[]).map(e=>({critical:!!e.critical,line:e.line,column:e.column}));
 console.log('Chrome native manifest diagnostics:',JSON.stringify(manifestErrors));
 assert.ok(!manifestErrors.some(e=>e.critical),'Critical manifest error');
 try{
  const result=await pageCdp.send('Page.getInstallabilityErrors');
  console.log('Chrome installability identifiers:',JSON.stringify((result.installabilityErrors||[]).map(e=>String(e.errorId).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100))));
 }catch{console.log('Native installability diagnostics unavailable in this Chrome build');}
 // Chromium supports installing the already-loaded page via its attached session
 // using only manifestId. Unlike the browser-level URL route, this does not
 // require fetching the homepage again in an independent WebContents.
 stage='page-attached install';
 pwaCdp=pageCdp;
 try{await pwaCdp.send('PWA.install',{manifestId});}
 catch(error){
  if(!/wasn't found|method not found/i.test(String(error?.message||'')))throw error;
  console.log('Page PWA domain unavailable; checking enabled browser target');
  pwaCdp=cdp;stage='browser-attached install';
  await pwaCdp.send('PWA.install',{manifestId,installUrlOrBundleUrl:origin+'/'});
 }
 installed=true;
 stage='configure installed display mode';
 await pwaCdp.send('PWA.changeAppUserSettings',{manifestId,displayMode:'standalone'});
 stage='OS app registration';
 await pwaCdp.send('PWA.getOsAppState',{manifestId});
 console.log('PASS: Chrome OS-integrated desktop PWA installation registered');
 async function launch(url){
  const before=new Set(context.pages());
  const {targetId}=await pwaCdp.send('PWA.launch',{manifestId,url});
  assert.ok(targetId);
  const {targetInfo}=await cdp.send('Target.getTargetInfo',{targetId});
  assert.ok(['tab','page'].includes(targetInfo.type),'Unexpected app target type');
  let page;
  for(let i=0;i<40&&!page;i++){
   for(const p of context.pages()){
    try{const s=await context.newCDPSession(p);const t=await s.send('Target.getTargetInfo');await s.detach();if(t.targetInfo.targetId===targetId){page=p;break;}}catch{}
   }
   if(!page&&targetInfo.type==='tab'){
    const candidates=context.pages().filter(p=>!before.has(p)&&p.url()===url);
    if(candidates.length===1&&await candidates[0].evaluate(()=>matchMedia('(display-mode: standalone)').matches).catch(()=>false))page=candidates[0];
   }
   if(!page)await delay(500);
  }
  assert.ok(page,'Installed app target unavailable');
  await page.waitForLoadState('domcontentloaded');assert.equal(new URL(page.url()).origin,origin);
  await page.waitForFunction(()=>matchMedia('(display-mode: standalone)').matches,{},{timeout:15000});
  return page;
 }
 if(preflight){
  stage='disabled Preview preflight';
  const p=await launch(origin+'/');
  const r=await p.evaluate(async()=>{const r=await fetch('/api/wellbeing/access',{cache:'no-store'});return {status:r.status,reason:(await r.json()).reason};});
  assert.equal(r.status,503);assert.equal(r.reason,'wellbeing_not_released');
  await p.close();stage='preflight uninstall';
  await pwaCdp.send('PWA.uninstall',{manifestId});installed=false;
  console.log('PASS: genuine installed standalone PWA preflight on disabled Preview; no cloud writes.');
 }else{
 stage='installed membership denial';
 for(const token of [null,free]){
  await context.clearCookies();
  if(token)await context.addCookies([{name:'kindelora_session',value:token,url:origin,httpOnly:true,secure:true}]);
  const p=await launch(origin+'/wellbeing/private-player?session=breathe-01');
  await p.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('not available'));
  assert.equal(await p.locator('#player').isVisible(),false);await p.close();
 }
 console.log('PASS: installed standalone App anonymous/free playback denial');
 await context.clearCookies();await context.addCookies([{name:'kindelora_session',value:plus,url:origin,httpOnly:true,secure:true}]);
 for(const pin of finalDrafts){
  stage='installed '+pin.id;
  const p=await launch(origin+'/wellbeing/private-player?session='+pin.id);
  await p.waitForFunction(()=>!document.querySelector('#player')?.hidden);
  assert.equal(await p.locator('#title').textContent(),pin.title);
  await p.locator('#player').evaluate(a=>a.play());await p.waitForFunction(()=>document.querySelector('#player').currentTime>0.3);
  await p.locator('#player').evaluate(a=>a.pause());assert.equal(await p.locator('#player').evaluate(a=>a.paused),true);
  assert.ok(Math.abs(await p.locator('#player').evaluate(a=>a.duration)-pin.duration)<0.5);
  await p.locator('#player').evaluate(a=>{a.currentTime=10;});await p.waitForFunction(()=>{const a=document.querySelector('#player');return !a.seeking&&Math.abs(a.currentTime-10)<1;});
  await p.locator('#player').evaluate(a=>a.play());await p.waitForFunction(()=>document.querySelector('#player').currentTime>10.3);
  await p.locator('#stop').click();assert.equal(await p.locator('#player').isVisible(),false);
  assert.equal(await p.evaluate(async()=>{for(const k of await caches.keys())for(const r of await(await caches.open(k)).keys())if(new URL(r.url).pathname.startsWith('/api/wellbeing/'))return true;return false;}),false);
  await p.close();console.log('PASS: genuinely installed desktop standalone PWA '+pin.id+' play/pause/seek/resume/stop, private cache exclusion');
 }
 stage='uninstall';await pwaCdp.send('PWA.uninstall',{manifestId});installed=false;
 console.log('PASS: actual installed desktop PWA six-category acceptance and uninstall; physical mobile installation not tested.');
 }
}catch(error){
 // Preserve useful fixed Chrome error categories without exposing URLs, tokens,
 // response payloads, or raw protocol messages.
 const message=String(error?.message||'');
 const reasons=[[/wasn't found|method not found/i,'CDP method unavailable'],[/not available in current profile/i,'web apps unavailable in Chrome profile'],[/couldn.t fetch install info/i,'Chrome could not fetch install info'],[/manifest.*(inconsistent|mismatch)|inconsistent.*manifest/i,'Chrome manifest identity mismatch'],[/kUserInstallDeclined/i,'Chrome install declined or manifest mismatch'],[/kNotValidManifestForWebApp/i,'Chrome rejected manifest'],[/kGetWebAppInstallInfoFailed/i,'Chrome install information unavailable'],[/kInstallURLLoadFailed/i,'Chrome install URL load failed'],[/kNoValidIconsInManifest/i,'Chrome rejected manifest icons'],[/kWebAppDisabled/i,'Chrome web apps disabled'],[/kWebContentsDestroyed/i,'Chrome install target destroyed'],[/timeout/i,'operation timed out']];
 const reason=reasons.find(([pattern])=>pattern.test(message))?.[1]||'unclassified';
 const code=message.match(/\b(k[A-Z][A-Za-z0-9]{2,80})\b/)?.[1]||'none';
 console.error('BLOCKED: installed PWA verification at '+stage+'; '+reason+'; result code '+code+'; no credentials logged');process.exitCode=1;
}
finally{
 if(installed&&pwaCdp){try{await pwaCdp.send('PWA.uninstall',{manifestId});}catch{process.exitCode=1;}}
 if(browser)await browser.close().catch(()=>{});
 if(chrome&&!chrome.killed)chrome.kill();
 await delay(500);await rm(profile,{recursive:true,force:true,maxRetries:3});
}
