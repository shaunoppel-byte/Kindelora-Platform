import {execFileSync,spawn} from 'node:child_process';
import {once} from 'node:events';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
await mkdir('cx-qa-artifacts',{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_BIN||undefined});
try {
 for(const width of [320,360,390,393,768,1440]){
  const context=await browser.newContext({viewport:{width,height:844}});
  await context.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await context.route('**/api/**',route=>route.fulfill({status:503,contentType:'application/json',body:'{}'}));
  const page=await context.newPage();
  for(const path of ['/','/discover-products.html','/discover-plus.html']){
   await page.goto('http://127.0.0.1:8765'+path);
   assert.equal(await page.locator('h1').count(),1,path);
   assert.equal(await page.locator('main').count(),1,path);
   assert.equal(await page.locator('html').getAttribute('lang'),'en');
   await page.keyboard.press('Tab');
   assert.equal(await page.evaluate(()=>document.activeElement?.className),'skip-link');
   await page.keyboard.press('Enter');
   assert.equal(await page.evaluate(()=>document.activeElement?.id),'main-content');
   assert.equal(await page.locator('link[rel="manifest"]').getAttribute('href'),'/manifest.webmanifest');
   assert.ok(await page.evaluate(async()=>{if(!('serviceWorker' in navigator))return false;const r=await Promise.race([navigator.serviceWorker.ready,new Promise(resolve=>setTimeout(()=>resolve(null),8000))]);return !!r&&new URL(r.scope).pathname==='/';}),path+' service worker readiness');
   const unnamed=await page.locator('main a, header a, footer a').evaluateAll(nodes=>nodes.filter(a=>!(a.innerText.trim()||a.getAttribute('aria-label')||a.querySelector('img[alt]:not([alt=""])'))).length);
   assert.equal(unnamed,0,path+' unnamed links');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path+' horizontal overflow '+width);
   assert.ok(await page.locator('nav[aria-label="Main navigation"]').isVisible());
   assert.ok(await page.locator('main a[href="/plus-account.html#register"]').isVisible(),path+' direct free signup');
   assert.ok(await page.locator('footer a[href="/legal-company.html"]').isVisible(),path+' legal link');
   const paymentNav=page.locator('footer nav[aria-label="Legal and customer information"] a[href="/payment-information.html"]');
   assert.ok(await paymentNav.isVisible(),path+' legal payment link');
   assert.equal((await paymentNav.innerText()).trim(),'Payments, cancellations and refunds');
   if(path==='/'){
    const guidance=page.locator('footer p a[href="/payment-information.html"]');
    assert.ok(await guidance.isVisible(),'homepage payment guidance');
    assert.equal((await guidance.innerText()).trim(),'Learn more about payments.');
   }
   assert.ok(await page.locator('footer a[href="/experience-centre-preview.html#analytics-preferences"]').isVisible(),path+' privacy preferences');
   assert.ok(await page.locator('footer').innerText().then(text=>text.includes('Registration No. 2026/907492/07')));

   if(width<=760){assert.ok(await page.locator('.kc-mobile-dock').isVisible());assert.ok(await page.locator('.kc-mobile-dock a').evaluateAll(nodes=>nodes.every(a=>{const r=a.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=-1&&r.right<=innerWidth+1})),path+' dock touch targets');assert.ok(await page.locator('.kc-mobile-dock a').evaluateAll(nodes=>nodes.length===5&&Math.max(...nodes.map(a=>a.getBoundingClientRect().top))-Math.min(...nodes.map(a=>a.getBoundingClientRect().top))<=1),path+' all five tabs occupy one row');}
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:'cx-qa-artifacts/'+width+'-'+(path==='/'?'home':path.slice(1,-5))+'.png',fullPage:true,animations:'disabled'});
   console.log(JSON.stringify({width,path,height:await page.evaluate(()=>document.documentElement.scrollHeight),performance:await page.evaluate(()=>{const n=performance.getEntriesByType('navigation')[0];return {domContentLoadedMs:Math.round(n.domContentLoadedEventEnd),loadMs:Math.round(n.loadEventEnd)};})}));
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
  // Legacy membership links remain navigable, but Explore contains no payment control.
  assert.equal(await page.locator('#plus-checkout-button').count(),0);
  await page.locator('#plus-checkout-panel a[href="/discover-plus.html"]').first().click();
  await page.waitForURL('**/discover-plus.html');
  for(const plan of ['monthly','annual']){
   await page.locator('main a[href="/plus-checkout.html?plan='+plan+'"]').first().click();
   await page.waitForURL('**/plus-checkout.html?plan='+plan);
   await page.waitForLoadState('networkidle');
   assert.ok(await page.locator('#checkout-submit').isDisabled());
   assert.equal(await page.locator('form[action^="https://"]').count(),0);
   await page.goto('http://127.0.0.1:8765/discover-plus.html');
  }
  await context.close();
 }
 // Synthetic membership response, no real customer records or network writes.
 const member=await browser.newContext({viewport:{width:393,height:844},serviceWorkers:'block'});
 try{
  await member.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:8765'?route.continue():route.abort());
  await member.route('**/api/**',route=>route.fulfill({status:503,contentType:'application/json',body:'{}'}));
  await member.route('**/api/plus/subscription',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({active:true,reason:'active'})}));
  const p=await member.newPage();
  for(const path of ['/','/discover-products.html','/discover-plus.html']){
   await p.goto('http://127.0.0.1:8765'+path);
   await p.locator('#kc-plus-identity').waitFor({state:'visible'});
   assert.equal(await p.locator('main a[href="/plus-account.html#register"]').isVisible(),false,path+' verified member sees no guest signup');
   assert.match(await p.locator('#kc-plus-identity').innerText(),/PLUS MEMBER/);
  }
 }finally{await member.close();}
// Chromium's headless shell keeps its single page visible. Use a real
// background tab under the CI virtual display for the suspension scenario.
async function displayBrowser(){
 let display;
 const env={...process.env};
 try{
  if(process.platform==='linux'&&!env.DISPLAY){
   display=spawn('Xvfb',['-displayfd','1','-screen','0','1440x1024x24','-nolisten','tcp'],{stdio:['ignore','pipe','inherit']});
   const number=await Promise.race([
    once(display.stdout,'data').then(([chunk])=>chunk.toString().trim()),
    once(display,'exit').then(()=>{throw Error('Virtual display unavailable')})
   ]);
   assert.match(number,/^\d+$/);
   env.DISPLAY=':'+number;
  }
  const app=await chromium.launch({headless:false,env,executablePath:env.BROWSER_BIN||undefined});
  return {app,async close(){try{await app.close()}finally{display?.kill()}}};
 }catch(error){display?.kill();throw error;}
}
// Exercise the actual journal script against isolated, in-memory browser fixtures.
 for(const width of [320,360,390,393,412,430,768,1440]){
  const controlled=width===390;
  const headed=controlled?await displayBrowser():null;
  const ctx=await (headed?.app||browser).newContext({viewport:{width,height:844},serviceWorkers:controlled?'allow':'block'});
  try{
   const local='http://127.0.0.1:8765';
   let vault=null,records=[],ended=false,interruptRead=false,writes=0;
   let setupWrites=0;
   const unexpected=[];
   await ctx.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url());
    if(url.origin!==local)return route.abort();
    if(!url.pathname.startsWith('/api/'))return route.continue();
    const send=data=>route.fulfill({status:200,json:data});
    if(url.pathname==='/api/member/entitlement')return send({authenticated:true,plus:!ended});
    if(req.headers().origin===local){
     if((url.pathname==='/api/reflect/entries'||req.headers()['x-reflect-read']==='entries')&&
        req.headers()['x-reflect-vault']!==vault?.vaultId){
      return route.fulfill({status:409,json:{error:'vault_changed'}});
     }
     if(req.method()==='POST'&&url.pathname==='/api/reflect/read'){
      const target=req.headers()['x-reflect-read'];
      if(target==='vault'&&req.headers()['x-reflect-delete-preview']==='1'){
       return send({vaultId:vault.vaultId,count:records.length,confirmation:'ab'.repeat(32)});
      }
      if(target==='vault')return send(vault?{...vault,readOnly:ended}:{available:false});
      if(target==='entries'&&interruptRead){interruptRead=false;return route.abort('failed');}
      if(target==='entries')return send({entries:records,readOnly:ended});
     }
     if(req.method()==='PUT'&&url.pathname==='/api/reflect/vault'&&!vault){
      setupWrites++;
      vault={available:true,vaultId:'cd'.repeat(32),...req.postDataJSON()};
      if(width===412)return route.abort('failed');
      return send({available:true,vaultId:vault.vaultId});
     }
     if(req.method()==='DELETE'&&url.pathname==='/api/reflect/vault'&&req.headers()['x-reflect-delete-confirmation']==='ab'.repeat(32)){
      const count=records.length;records=[];vault=null;
      return send({deleted:true,count});
     }
     if(req.method()==='DELETE'&&url.pathname==='/api/reflect/entries'){
      const {entryId,revision}=req.postDataJSON();
      if(entryId!==records[0]?.entryId||revision!==1)return route.fulfill({status:409,json:{error:'revision_conflict'}});
      records=[];
      return send({deleted:true,entryId,revision});
     }
     if(req.method()==='POST'&&url.pathname==='/api/reflect/entries'){
      writes++;
      records.push(req.postDataJSON());
      if(width===360){interruptRead=true;return route.abort('failed');}
      if(controlled)return route.abort('failed');
      const {entryId,revision}=records.at(-1);
      return send({saved:true,entryId,revision});
     }
    }
    unexpected.push(url.pathname);
    return route.fulfill({status:403,json:{}});
   });
   const p=await ctx.newPage();
   p.setDefaultTimeout(8000);
   async function selectionFile(format){
    await p.locator('#selected-format').selectOption(format);
    p.once('dialog',dialog=>dialog.accept());
    const pending=p.waitForEvent('download');
    await p.locator('#download-selected').click();
    const file=await pending;
    assert.equal(file.suggestedFilename(),'kindelora-reflect-selection.'+format);
    const chunks=[];
    for await(const chunk of await file.createReadStream())chunks.push(chunk);
    await file.delete();
    const output=Buffer.concat(chunks).toString('utf8');
    assert.ok(!output.includes(code));
    assert.doesNotMatch(output,/entryId|ciphertext|wrappedKey|UNSAVEDPRIVATEWORDS/);
    return output;
   }
   if(controlled){
    await p.goto(local+'/offline.html');
    await p.evaluate(async()=>{
     await navigator.serviceWorker.register('/sw.js',{scope:'/'});
     await navigator.serviceWorker.ready;
    });
   }
   await p.goto(local+'/wellbeing/reflect-journal.html');
   if(controlled)assert.ok(await p.evaluate(()=>!!navigator.serviceWorker.controller));
   await p.locator('#create-vault').click();
   const code=await p.locator('#recovery-code').textContent();
   assert.equal(code.length,48);
   assert.equal(vault,null);
   assert.ok(await p.locator('#confirm-vault').isDisabled());
   const recoveryDownload=p.waitForEvent('download');
   await p.locator('#download-recovery').click();
   const recoveryFile=await recoveryDownload;
   const recoveryStream=await recoveryFile.createReadStream();
   let savedCopy='';
   for await(const chunk of recoveryStream)savedCopy+=chunk.toString();
   await recoveryFile.delete();
   assert.ok(savedCopy.includes(code));
   await p.locator('#backup-copy').fill(code.slice(1));
   await p.locator('#check-backup').click();
   assert.match(await p.locator('#backup-result').textContent(),/does not match/);
   await p.locator('#backup-copy').fill(savedCopy);
   await p.locator('#check-backup').click();
   assert.match(await p.locator('#backup-result').textContent(),/copy matches/);
   assert.equal(await p.locator('#backup-copy').inputValue(),'');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.equal(setupWrites,0);
   await p.locator('#backup-ack').check();
   await p.locator('#confirm-vault').click();
   await p.locator('#entries p').waitFor();
   assert.equal(setupWrites,1);
   assert.equal(await p.locator('#backup-result').textContent(),'');
   console.log('REFLECT saved recovery file verified at width '+width);
   await p.locator('#writing-focus').click();
   assert.ok(await p.locator('#entries').isHidden());
   assert.ok(await p.locator('#lock-vault').isVisible());
   await p.locator('#entry-kind').selectOption('gratitude');
   await p.locator('#suggest-prompt').click();
   const firstQuestion=await p.locator('#writing-prompt').textContent();
   await p.locator('#suggest-prompt').click();
   assert.notEqual(await p.locator('#writing-prompt').textContent(),firstQuestion);
   await p.locator('#use-prompt').click();
   assert.match(await p.locator('#entry-title').inputValue(),/comfort/);
   await p.locator('#entry-text').fill('界'.repeat(11000));
   assert.ok(await p.locator('#save-entry').isDisabled());
   assert.match(await p.locator('#writing-limit').textContent(),/too long/);
   assert.equal((await p.locator('#entry-text').inputValue()).length,11000);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await p.keyboard.press('Escape');
   assert.ok(await p.locator('#entries').isVisible());
   assert.equal(writes,0);
   await p.locator('#entry-title').fill('');
   await p.locator('#entry-kind').selectOption('free');
   await p.locator('#entry-text').fill('Synthetic journal only');
   assert.ok(await p.locator('#save-entry').isEnabled());
   console.log('REFLECT focus, prompts and entry limits passed at width '+width);
   await p.locator('#entry-form button[type=submit]').click();
   if(width===360){
    await p.locator('#journal-status').filter({hasText:'Save could not be confirmed'}).waitFor();
    await p.locator('#entry-form button[type=submit]').click();
   }
   await p.locator('#entries article').waitFor();
   assert.equal(writes,1);
   if(width===360)console.log('REFLECT recovered after losing both acknowledgement and first read without another write');
   assert.equal(records.length,1);
   assert.equal(await p.locator('#entry-form').getAttribute('data-revision'),'1');
   if(controlled)console.log('REFLECT verified a lost response without replaying the save');
   assert.ok(!JSON.stringify([vault,records]).includes(code));
   assert.ok(!JSON.stringify(records).includes('Synthetic journal only'));
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Journal overflow '+width);
   await p.locator('#library-period').selectOption('custom');
   await p.locator('#library-from').fill('2024-02-29');
   await p.locator('#library-to').fill('2024-02-28');
   assert.match(await p.locator('#library-count').textContent(),/end date/);
   assert.ok(await p.locator('#select-visible').isDisabled());
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await p.locator('#library-kind').selectOption('gratitude');
   await p.locator('#review-month').click();
   await p.locator('#monthly-prompt').waitFor();
   assert.ok(await p.locator('#review-prompt').isHidden());
   await p.locator('#monthly-prompt').selectOption({index:1});
   await p.locator('#write-review').click();
   assert.equal(await p.locator('#entry-kind').inputValue(),'monthly');
   assert.match(await p.locator('#entry-title').inputValue(),/kindness/);
   assert.equal(records.length,1);
   console.log('REFLECT monthly review and custom filters passed at width '+width);
   p.once('dialog',dialog=>dialog.accept());
   await p.locator('#new-entry').click();
   await p.locator('#review-week').click();
   await p.locator('#report-preview').waitFor();
   assert.match(await p.locator('#review-position').textContent(),/1 of 1/);
   assert.ok(await p.locator('#later-entry').isDisabled());
   await p.locator('#review-prompt').selectOption({index:2});
   await p.locator('#write-review').click();
   assert.equal(await p.locator('#entry-kind').inputValue(),'weekly');
   assert.match(await p.locator('#entry-title').inputValue(),/small win/);
   assert.equal(records.length,1);
   p.once('dialog',dialog=>dialog.accept());
   await p.locator('#new-entry').click();
   assert.equal(await p.locator('#entry-text').inputValue(),'');
   assert.equal(await p.locator('#entry-form').getAttribute('data-entry-id'),null);
   await p.locator('#entry-text').fill('Unsaved second draft');
   p.once('dialog',dialog=>dialog.dismiss());
   await p.getByRole('button',{name:'Edit',exact:true}).click();
   assert.equal(await p.locator('#entry-text').inputValue(),'Unsaved second draft');
   await p.locator('#select-visible').click();
   assert.ok(await p.locator('#print-journal').isEnabled());
   await p.locator('#library-search').fill('not in this entry');
   assert.ok(await p.locator('#print-journal').isDisabled());
   assert.equal(await p.locator('#entries article').count(),0);
   if(width===1440){
    await p.locator('#clear-filters').click();
    const lines=Array.from({length:120},(_,i)=>'SyntheticLine'+String(i).padStart(3,'0'));
    await p.locator('#entry-title').fill('Selected story');
    await p.locator('#entry-text').fill(lines.join('\n'));
    await p.locator('#entry-form button[type=submit]').click();
    const story=p.locator('#entries article').filter({hasText:'Selected story'});
    await story.locator('input[type=checkbox]').check();
    await p.locator('#entry-text').fill('UNSAVEDPRIVATEWORDS');
    for(const format of ['A4','Letter']){
     await p.locator('#print-journal').click();
     await p.locator('#report-preview').waitFor();
     const output=await selectionFile(format==='A4'?'txt':'json');
     assert.doesNotMatch(output,/Synthetic journal only/);
     assert.deepEqual(output.match(/SyntheticLine[0-9]+/g),lines);
     const pdf=await p.pdf({format,printBackground:true});
     const text=execFileSync('pdftotext',['-layout','-','-'],{input:pdf,encoding:'utf8'});
     const pages=text.trim().split('\f');
     assert.ok(pages.length>1&&pages.every(page=>page.trim().length>0));
     assert.deepEqual(text.match(/SyntheticLine[0-9]+/g),lines);
     assert.match(text,/Selected story/);
     assert.doesNotMatch(text,/Synthetic journal only|UNSAVEDPRIVATEWORDS|Back to library|Lock journal|Listen to this entry|weekly reflection/);
     assert.ok(!text.includes(code));
     if(await p.locator('#report-preview').isVisible())await p.locator('#back-library').click();
     assert.equal(await p.locator('#print-report').textContent(),'');
     assert.equal(await p.locator('#entry-text').inputValue(),'UNSAVEDPRIVATEWORDS');
     console.log('REFLECT '+format+' PDF verified '+pages.length+' pages, all 120 lines, selected entry only');
    }
    // Both saved entries contain the broad query, only one has the full phrase.
    await p.locator('#library-search').fill('SyNtHeTiC');
    assert.equal(await p.locator('#entries article').count(),2);
    assert.ok(await p.locator('#print-journal').isDisabled());
    records=records.slice(0,1);
   }
   await p.locator('#library-search').fill('SyNtHeTiC journal only');
   assert.equal(await p.locator('#entries article').count(),1);
   await p.locator('#lock-vault').click();
   assert.equal(await p.locator('#entry-text').inputValue(),'');
   assert.equal(await p.locator('#library-search').inputValue(),'');
   assert.equal(await p.locator('#recovery-code').textContent(),'');
   await p.locator('#recovery-input').fill(savedCopy);
   await p.locator('#unlock-vault').click();
   await p.locator('#entries article p').waitFor();
   assert.equal(await p.locator('#entries article p').textContent(),'Synthetic journal only');
   if(controlled){
    const lifecycle=await ctx.newCDPSession(p);
    // Playwright normally emulates a foreground tab even while Chromium
    // backgrounds it. Allow native visibility transitions for this check.
    await lifecycle.send('Emulation.setFocusEmulationEnabled',{enabled:false});
    await p.evaluate(()=>{
     window.lifecycleEvidence=[];
     for(const event of ['freeze','resume','visibilitychange']){
      document.addEventListener(event,()=>window.lifecycleEvidence.push([event,document.visibilityState]));
     }
    });
    const beforePause=writes;
    await p.locator('#entry-text').fill('Unsaved paused fixture');
    await p.locator('#library-search').fill('Private filter');
    const foreground=await ctx.newPage();
    await foreground.bringToFront();
    await p.waitForFunction(()=>document.hidden,null,{polling:100,timeout:5000});
    try{
     await lifecycle.send('Page.setWebLifecycleState',{state:'frozen'});
    }finally{
     await lifecycle.send('Page.setWebLifecycleState',{state:'active'});
     await lifecycle.send('Emulation.setFocusEmulationEnabled',{enabled:true});
     await lifecycle.detach();
     await p.bringToFront();
     await foreground.close();
    }
    const signals=await p.evaluate(()=>window.lifecycleEvidence);
    console.log('Chromium lifecycle events',JSON.stringify(signals));
    assert.ok(signals.some(([event])=>event==='freeze'));
    assert.ok(signals.some(([event])=>event==='resume'));
    await p.locator('#recovery-input').waitFor().catch(async error=>{
     console.log('Resume state',await p.evaluate(()=>({visibility:document.visibilityState,online:navigator.onLine,locked:document.querySelector('#journal-panel').hidden,retry:!document.querySelector('#retry-access').hidden})));
     throw error;
    });
    assert.ok(await p.locator('#journal-panel').isHidden());
    assert.equal(await p.locator('#entry-text').inputValue(),'');
    assert.equal(await p.locator('#library-search').inputValue(),'');
    assert.equal(await p.locator('#entries article').count(),0);
    assert.equal(await p.locator('#recovery-input').inputValue(),'');
    assert.equal(writes,beforePause);
    await p.locator('#recovery-input').fill(savedCopy);
    await p.locator('#unlock-vault').click();
    await p.locator('#entries article p').waitFor();
    assert.equal(await p.locator('#entries article p').textContent(),'Synthetic journal only');
    console.log('PASS REFLECT controlled Chromium lifecycle freeze, privacy lock and recovery');
    await p.locator('#entry-text').fill('Unsaved offline fixture');
    await ctx.setOffline(true);
    try{
     await p.locator('#journal-panel').waitFor({state:'hidden'});
     assert.equal(await p.locator('#entry-text').inputValue(),'');
     assert.equal(await p.locator('#entries article').count(),0);
     assert.match(await p.locator('#journal-status').textContent(),/offline/);
    }finally{await ctx.setOffline(false);}
    await p.locator('#recovery-input').waitFor();
    assert.ok(await p.locator('#journal-panel').isHidden());
    assert.equal(await p.locator('#recovery-input').inputValue(),'');
    assert.equal(records.length,1);
    const cached=await p.evaluate(async()=>{
     const hits=[];
     for(const name of await caches.keys()){
      const cache=await caches.open(name);
      for(const request of await cache.keys()){
       const path=new URL(request.url).pathname;
       if(path.includes('reflect-journal')||path.startsWith('/api/reflect/'))hits.push(path);
      }
     }
     return hits;
    });
    assert.deepEqual(cached,[]);
    console.log('REFLECT controlled worker offline lock, cache and reconnect passed');
   }
   if(!controlled){
    const previous=vault.vaultId;
    vault.vaultId='ef'.repeat(32);
    const before=writes;
    await p.locator('#entry-text').fill('Unsaved in a stale tab');
    await p.locator('#entry-form button[type=submit]').click();
    await p.locator('#retry-access').waitFor();
    assert.equal(await p.locator('#entry-text').inputValue(),'');
    assert.equal(await p.locator('#entries article').count(),0);
    assert.equal(writes,before);
    vault.vaultId=previous;
    await p.locator('#retry-access').click();
    await p.locator('#unlock-panel').waitFor();
    console.log('REFLECT stale tab locked and access rechecked at width '+width);
   }
   ended=true;
   const inaccessible={entryId:'reflect-'+'7'.repeat(32),revision:1,iv:'12'.repeat(12),ciphertext:'34'.repeat(40)};
   records.unshift(inaccessible);
   await p.reload();
   await p.locator('#recovery-input').fill(code);
   await p.locator('#unlock-vault').click();
   await p.locator('#entries article p').waitFor();
   assert.ok(await p.locator('#owner-notice').isVisible());
   assert.ok(await p.locator('#library-warning').isVisible());
   assert.ok(await p.locator('#export-journal').isDisabled());
   assert.equal(await p.locator('#entries article').count(),1);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.ok(await p.locator('#entry-form').isHidden());
   assert.equal(await p.getByRole('button',{name:'Edit',exact:true}).count(),0);
   assert.ok(await p.locator('#lock-vault').isVisible());
   await p.locator('#entries input[type=checkbox]').check();
   await p.evaluate(()=>{
    window.print=()=>{window.printSnapshot=document.querySelector('#print-report').textContent;};
   });
   await p.locator('#print-journal').click();
   await p.locator('#report-preview').waitFor();
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.ok(await p.locator('#write-review').isHidden());
   console.log('REFLECT weekly review and owner limits passed at width '+width);
   assert.ok(await p.locator('#partial-preview').isVisible());
   const selected=JSON.parse(await selectionFile('json'));
   assert.equal(selected.entries.length,1);
   assert.equal(selected.entries[0].text,'Synthetic journal only');
   assert.match(await selectionFile('txt'),/Synthetic journal only/);
   console.log('REFLECT selected text and JSON verified at width '+width);
   p.once('dialog',dialog=>dialog.accept());
   await p.locator('#confirm-print').click();
   await p.waitForFunction(()=>window.printSnapshot?.includes('Synthetic journal only'));
   assert.equal(await p.locator('#print-report').textContent(),'');
   assert.ok(!(await p.evaluate(()=>window.printSnapshot)).includes(code));
   console.log('REFLECT draft, search, lock and report selection passed at width '+width);
   p.once('dialog',dialog=>dialog.accept());
   assert.equal(records.shift(),inaccessible);
   await p.locator('#retry-library').click();
   await p.locator('#library-warning').waitFor({state:'hidden'});
   assert.ok(await p.locator('#export-journal').isEnabled());
   assert.ok(await p.locator('#entry-form').isHidden());
   console.log('REFLECT partial library and former owner retry passed at width '+width);
   const downloaded=p.waitForEvent('download');
   await p.locator('#export-journal').click();
   const file=await downloaded;
   const stream=await file.createReadStream();
   let json='';
   for await(const chunk of stream)json+=chunk.toString();
   const payload=JSON.parse(json);
   assert.equal(payload.entries.length,1);
   assert.equal(payload.entries[0].text,'Synthetic journal only');
   assert.ok(!json.includes(code));
   await file.delete();
   p.once('dialog',dialog=>dialog.accept());
   await p.getByRole('button',{name:'Delete',exact:true}).click();
   await p.locator('#journal-status').filter({hasText:'Private reflection deleted.'}).waitFor();
   assert.equal(records.length,0);
   await p.locator('#lock-vault').click();
   await p.locator('#delete-vault').click();
   await p.locator('#delete-panel').waitFor();
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await p.locator('#delete-phrase').fill('DELET');
   assert.ok(await p.locator('#confirm-delete').isDisabled());
   await p.locator('#cancel-delete').click();
   assert.ok(vault);
   assert.equal(await p.locator('#delete-phrase').inputValue(),'');
   await p.locator('#delete-vault').click();
   await p.locator('#delete-phrase').fill('DELETE');
   await p.locator('#confirm-delete').click();
   await p.locator('#journal-status').filter({hasText:'Vault and private entries deleted'}).waitFor();
   assert.equal(vault,null);
   console.log('REFLECT whole journal cancellation and confirmation passed at width '+width);
   console.log('REFLECT revision-checked owner deletion passed at width '+width);
   console.log('REFLECT expired owner read and download passed at width '+width);
   assert.deepEqual(unexpected,[]);
   console.log('REFLECT synthetic create, save, lock and reopen passed at width '+width);
  }finally{try{await ctx.close()}finally{await headed?.close()}}
 }
} finally {await browser.close();}

// Exercise the same client against real Pages functions after the mocked failure scenarios.
await import('./reflect-browser-integration.mjs');
