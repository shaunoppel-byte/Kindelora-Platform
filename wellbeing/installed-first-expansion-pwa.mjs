// Genuine policy-installed desktop PWA on a disposable GitHub-hosted runner; no --app URL simulation.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile,mkdir,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {firstExpansionPins} from './authenticated-release-probe.mjs';
const pins=await firstExpansionPins();
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const origin=process.env.QA_PREVIEW_ORIGIN,plus=process.env.QA_PLUS_TOKEN,free=process.env.QA_FREE_TOKEN;
assert.match(origin||'',/^https:\/\/[a-z0-9-]+\.kindelora\.pages\.dev$/);
const preflight=process.env.QA_PWA_PREFLIGHT==='true';
if(!preflight){assert.match(plus||'',/^[a-f0-9]{64}$/);assert.match(free||'',/^[a-f0-9]{64}$/);}
const {chromium}=await import(pathToFileURL(process.env.WELLBEING_PLAYWRIGHT_MODULE).href);
const profile=await mkdtemp(join(tmpdir(),'kin-installed-pwa-'));
let chrome,browser,cdp,pageCdp,policyOwned=false,nativeInstalled=false,stage='startup';
const manifestId=origin+'/';
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
assert.match(process.env.GITHUB_RUN_ID||'',/^\d+$/);
const policyDir='/etc/opt/chrome/policies/managed';
const policyFile=policyDir+'/kindelora-qa-'+process.env.GITHUB_RUN_ID+'.json';
const localPolicy=join(profile,'policy.json');
const home=join(profile,'home'),data=join(home,'.local','share');
const chromeEnv={...process.env,HOME:home,XDG_DATA_HOME:data,XDG_CONFIG_HOME:join(home,'.config'),XDG_CACHE_HOME:join(home,'.cache')};
for(const key of Object.keys(chromeEnv))if(/TOKEN|SECRET|PASSWORD|CF_ACCOUNT|QA_PLUS|QA_FREE/i.test(key))delete chromeEnv[key];
const chromeBinary=process.env.WELLBEING_CHROME_BINARY||'google-chrome';
const commonArgs=['--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required','--user-agent=KINDELORA-QA/1.0 (+https://kindelora.pages.dev)'];
const hash=createHash('sha256').update(createHash('sha256').update(manifestId).digest()).digest('hex').slice(0,32);
const appId=[...hash].map(ch=>String.fromCharCode(97+parseInt(ch,16))).join('');
try{
 stage='isolated runner install policy';
 await mkdir(join(data,'applications'),{recursive:true});
 await mkdir(join(home,'Desktop'),{recursive:true});
 await mkdir(chromeEnv.XDG_CONFIG_HOME,{recursive:true});
 await writeFile(join(chromeEnv.XDG_CONFIG_HOME,'user-dirs.dirs'),'XDG_DESKTOP_DIR="$HOME/Desktop"\n',{mode:0o600});
 await writeFile(localPolicy,JSON.stringify({WebAppInstallForceList:[{url:manifestId,default_launch_container:'window',create_desktop_shortcut:true,install_as_shortcut:false}]}),{mode:0o600});
 execFileSync('sudo',['mkdir','-p',policyDir],{stdio:'ignore'});
 execFileSync('sudo',['test','!','-e',policyFile],{stdio:'ignore'});
 policyOwned=true;
 execFileSync('sudo',['install','-m','0644',localPolicy,policyFile],{stdio:'ignore'});
 chrome=spawn(chromeBinary,[...commonArgs,'--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','about:blank'],{stdio:'ignore',env:chromeEnv});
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
 stage='OS installed app registration';
 // Verify Chrome created a real OS launch entry for the exact manifest-derived
 // installed application ID. No fabricated shortcut or --app URL is used.
 async function hasLauncher(){
  for(const directory of [join(data,'applications'),join(home,'Desktop')]){
   let files=[];try{files=await readdir(directory);}catch{}
   for(const name of files.filter(n=>n.endsWith('.desktop')&&n.includes(appId))){
    const contents=await readFile(join(directory,name),'utf8');
    if(contents.includes('--app-id='+appId)&&/^Name=.*KINDELORA/im.test(contents))return true;
   }
  }
  return false;
 }
 let shortcut=false;
 for(let i=0;i<30&&!shortcut;i++){shortcut=await hasLauncher();if(!shortcut)await delay(1000);}
 if(shortcut){
  console.log('PASS: Chrome generated OS launch entry for exact installed KINDELORA App ID');
 }else{
  // An absent desktop shortcut is not a proof of installation. Ask Chrome's
  // native PWA domain to install the exact manifest, then require OS state
  // and a real standalone app target (never --app=<url> or a synthetic mode).
  stage='native Chrome PWA installation';
  const state=async()=>cdp.send('PWA.getOsAppState',{manifestId});
  let existing=false;
  try{const current=await state();existing=Number.isInteger(current.badgeCount)&&Array.isArray(current.fileHandlers);}catch{}
  if(!existing){
   await cdp.send('PWA.install',{manifestId,installUrlOrBundleUrl:manifestId});
  }
  const installed=await state();
  assert.ok(Number.isInteger(installed.badgeCount)&&Array.isArray(installed.fileHandlers),'Native OS app state unavailable');
  await cdp.send('PWA.changeAppUserSettings',{manifestId,displayMode:'standalone'});
  nativeInstalled=true;
  console.log('PASS: native Chrome PWA installation and OS state verified for exact manifest identity');
 }
 async function launch(url){
  const before=new Set(context.pages());
  if(nativeInstalled){
   await cdp.send('PWA.launch',{manifestId});
  }else{
   const launched=spawn(chromeBinary,[...commonArgs,'--app-id='+appId],{stdio:'ignore',env:chromeEnv});
   launched.on('error',()=>{});
  }
  let page;
  for(let i=0;i<60&&!page;i++){
   for(const p of context.pages()){
    if(before.has(p))continue;
    try{if(new URL(p.url()).origin===origin&&await p.evaluate(()=>matchMedia('(display-mode: standalone)').matches)) {page=p;break;}}catch{}
   }
   if(!page)await delay(500);
  }
  assert.ok(page,'Installed app target unavailable');
  assert.equal(new URL(page.url()).origin,origin);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForFunction(()=>matchMedia('(display-mode: standalone)').matches,{},{timeout:15000});
  if(page.url()!==url)await page.goto(url,{waitUntil:'domcontentloaded'});
  assert.equal(page.url(),url);
  assert.equal(await page.evaluate(()=>matchMedia('(display-mode: standalone)').matches),true);
  return page;
 }
 if(preflight){
  stage='disabled Preview preflight';
  const p=await launch(origin+'/');
  const r=await p.evaluate(async()=>{const r=await fetch('/api/wellbeing/access',{cache:'no-store'});return {status:r.status,reason:(await r.json()).reason};});
  assert.equal(r.status,503);assert.equal(r.reason,'wellbeing_not_released');
  await p.close();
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
 for(const pin of pins){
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
 console.log('PASS: actual installed desktop PWA nine-recording acceptance; physical mobile installation not tested.');
 }
}catch(error){
 // Preserve useful fixed Chrome error categories without exposing URLs, tokens,
 // response payloads, or raw protocol messages.
 const message=String(error?.message||'');
 const reasons=[[/did not create an installed OS app launcher/i,'OS launcher not registered'],[/native OS app state/i,'Native OS state unavailable'],[/wasn't found|method not found/i,'CDP method unavailable'],[/not available in current profile/i,'web apps unavailable in Chrome profile'],[/couldn.t fetch install info/i,'Chrome could not fetch install info'],[/manifest.*(inconsistent|mismatch)|inconsistent.*manifest/i,'Chrome manifest identity mismatch'],[/kUserInstallDeclined/i,'Chrome install declined or manifest mismatch'],[/kNotValidManifestForWebApp/i,'Chrome rejected manifest'],[/kGetWebAppInstallInfoFailed/i,'Chrome install information unavailable'],[/kInstallURLLoadFailed/i,'Chrome install URL load failed'],[/kNoValidIconsInManifest/i,'Chrome rejected manifest icons'],[/kWebAppDisabled/i,'Chrome web apps disabled'],[/kWebContentsDestroyed/i,'Chrome install target destroyed'],[/timeout/i,'operation timed out']];
 const reason=reasons.find(([pattern])=>pattern.test(message))?.[1]||'unclassified';
 const code=message.match(/\b(k[A-Z][A-Za-z0-9]{2,80})\b/)?.[1]||'none';
 console.error('BLOCKED: installed PWA verification at '+stage+'; '+reason+'; result code '+code+'; no credentials logged');process.exitCode=1;
}
finally{
 if(browser)await browser.close().catch(()=>{});
 if(chrome&&!chrome.killed)chrome.kill();
 await delay(500);
 if(policyOwned){
  try{execFileSync('sudo',['rm','--',policyFile],{stdio:'ignore'});execFileSync('sudo',['test','!','-e',policyFile],{stdio:'ignore'});}
  catch{console.error('BLOCKED: isolated policy cleanup failed');process.exitCode=1;}
 }
 await rm(profile,{recursive:true,force:true,maxRetries:3});
 console.log('PASS: disposable Chrome profile removed');
}
