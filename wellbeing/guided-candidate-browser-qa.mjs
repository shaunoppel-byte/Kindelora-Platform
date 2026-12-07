// Loopback-only Chromium media QA. Actual uploaded draft bytes; synthetic membership/storage.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,extname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {onRequestGet as access} from '../functions/api/wellbeing/access.js';
import {onRequestGet as catalogue} from '../functions/api/wellbeing/catalogue.js';
import {onRequestGet as session} from '../functions/api/wellbeing/session.js';
import {onRequestGet as audio} from '../functions/api/wellbeing/audio.js';

// Exact acquired recording browser QA, loopback only; no production IDs allocated.
// Synthetic entitlements and storage never leave the test process.
const root=process.env.WELLBEING_GUIDED_QA_ROOT;
const pw=process.env.WELLBEING_PLAYWRIGHT_MODULE;
assert.ok(root&&pw,'Private QA files and browser dependency required');
const {chromium}=await import(pathToFileURL(pw).href);
const sha=b=>createHash('sha256').update(b).digest('hex');
const records=new Map();
const batch=process.env.WELLBEING_GUIDED_QA_BATCH||'original-six';
assert.ok(['original-six','official-seven','lake-waves'].includes(batch),'Unknown isolated fixture batch');
const config=batch==='lake-waves'?{path:'wellbeing/lake-waves-technical-evidence.json',run:47649070099,count:1,categories:['soundscapes']}:batch==='official-seven'?{path:'wellbeing/official-dvids-technical-evidence.json',run:47639740063,count:7,categories:['breathe','sleep','reset']}:{path:'wellbeing/guided-acquisition-technical-evidence.json',run:47630659163,count:6,categories:['reset','meditate','daily-calm']};
const evidence=JSON.parse(await readFile(config.path,'utf8'));
assert.equal(evidence.workflowRun,config.run);assert.equal(evidence.recordings.length,config.count);
const counts=new Map();
for(const pin of evidence.recordings){
 assert.ok(pin.fullDecodeVerified&&pin.approved===false&&pin.commercialRightsVerified===false);
 assert.ok(config.categories.includes(pin.category));
 const bytes=await readFile(join(root,pin.candidate+'.mp3'));
 assert.equal(sha(bytes),pin.sourceSha256);
 assert.equal(bytes.length,pin.sourceBytes);
 const n=(counts.get(pin.category)||0)+1;counts.set(pin.category,n);
 const id=pin.category+'-'+String(n).padStart(2,'0');
 assert.ok(!records.has(id));
 // These synthetic entitlement and approval flags never leave loopback.
 records.set(id,{bytes,meta:{size:bytes.length,etag:pin.sourceSha256,customMetadata:{approved:'true',commercialRightsVerified:'true'},httpMetadata:{contentType:'audio/mpeg'}},session:{id,title:pin.title,duration:Math.round(pin.duration),cues:[],mode:'recorded',creator:pin.creator,attribution:pin.creator+'; isolated candidate test only',approved:true}});
}
assert.equal(records.size,config.count);
const pepper='local-browser-test-only'.repeat(3);
const plus='a'.repeat(64),free='b'.repeat(64);
const members=new Map([[sha(plus+pepper),'fixture-plus'],[sha(free+pepper),'fixture-free']]);
const db={prepare(sql){return {bind(...args){return {async first(){if(sql.includes('member_sessions')){const id=members.get(args[0]);return id?{id}:null;}return {entitled:args[0]==='fixture-plus'?1:0};}}}}}};
const store={
 async head(key){const id=/^approved\/audio\/([^/]+)\.mp3$/.exec(key)?.[1];return records.get(id)?.meta||null;},
 async get(key,options){
  if(key==='approved/catalogue.json')return {json:async()=>({approved:true,sessions:[...records.values()].map(({session:s})=>({id:s.id,title:s.title,duration:s.duration,approved:true}))})};
  const sid=/^approved\/sessions\/([^/]+)\.json$/.exec(key)?.[1];if(sid)return records.has(sid)?{json:async()=>records.get(sid).session}:null;
  const aid=/^approved\/audio\/([^/]+)\.mp3$/.exec(key)?.[1],r=records.get(aid);if(!r)return null;
  const part=options?.range;if(part)assert.equal(options.onlyIf.etagMatches,r.meta.etag);
  return {...r.meta,range:part,body:part?r.bytes.subarray(part.offset,part.offset+part.length):r.bytes};
 }
};
const env={DB:db,WELLBEING_PRIVATE:store,MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:pepper,KINDELORA_WELLBEING_RELEASE_APPROVED:'true'};
const handlers={'/api/wellbeing/access':access,'/api/wellbeing/catalogue':catalogue,'/api/wellbeing/session':session,'/api/wellbeing/audio':audio};
const cwd=resolve('.');
const allowedRoot=new Set(['/index.html','/app.js','/affirmation-preview.js','/member-favourites.js','/member-favourites.css','/message-catalogue.json','/manifest.webmanifest','/icon.svg','/privacy.html','/terms.html','/offline.html','/sw.js']);
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
let apiTransportDown=false, audioOriginRequests=0, droppedAudioRequests=0;
const server=createServer(async(req,res)=>{
 try{
  if(req.method!=='GET'){res.writeHead(405);res.end();return;}
  const url=new URL(req.url,'http://127.0.0.1'),path=decodeURIComponent(url.pathname);
  if(handlers[path]){
   if(path==='/api/wellbeing/audio')audioOriginRequests++;
   if(apiTransportDown){
    if(path==='/api/wellbeing/audio')droppedAudioRequests++;
    req.socket.destroy();return;
   }
   const response=await handlers[path]({env,request:new Request('http://127.0.0.1'+req.url,{headers:req.headers})});
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
  }
  const file=path==='/'?'/index.html':path;
  if(!(allowedRoot.has(file)||/^\/wellbeing\/[a-z0-9-]+\.(html|mjs)$/.test(file)||file.startsWith('/assets/'))){res.writeHead(404);res.end();return;}
  const full=resolve(cwd,'.'+file);if(!full.startsWith(cwd+sep))throw Error('Invalid path');
  const bytes=await readFile(full);
  res.writeHead(200,{'Content-Type':mime[extname(full)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--autoplay-policy=no-user-gesture-required']});
 for(const [name,viewport] of [['desktop',{width:1280,height:900}],['mobile viewport',{width:390,height:844}]]){
  let context=await browser.newContext({viewport,serviceWorkers:'allow'});
  try{
   let page=await context.newPage();
   page.setDefaultTimeout(20000);
   page.setDefaultNavigationTimeout(30000);
   console.log('START:',name,'guest/free and PLUS playback');
   const player=id=>origin+'/wellbeing/private-player.html?session='+id;
   for(const identity of [null,free]){
    await context.clearCookies();
    if(identity)await context.addCookies([{name:'kindelora_session',value:identity,domain:'127.0.0.1',path:'/api',httpOnly:true}]);
    for(const id of records.keys()){
     await page.goto(player(id));
     await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('not available'));
     assert.equal(await page.locator('#player').isVisible(),false);
     const status=await page.evaluate(async id=>(await fetch('/api/wellbeing/audio?id='+id,{cache:'no-store'})).status,id);
     assert.equal(status,identity?403:401);
    }
   }
   await context.clearCookies();
   await context.addCookies([{name:'kindelora_session',value:plus,domain:'127.0.0.1',path:'/api',httpOnly:true}]);
   await page.goto(origin+'/wellbeing/member-hub.html');
   await page.waitForFunction(()=>!document.querySelector('#sessions').hidden);
   assert.equal(await page.locator('#sessions a').count(),records.size);
   for(const id of records.keys()){
    await page.goto(player(id));
    await page.waitForFunction(()=>!document.querySelector('#player').hidden);
    assert.equal(await page.locator('#title').textContent(),records.get(id).session.title);
    assert.ok((await page.locator('#status').textContent()).includes(records.get(id).session.creator));
    await page.locator('#player').evaluate(a=>a.play());
    await page.waitForFunction(()=>document.querySelector('#player').currentTime>0.3);
    await page.locator('#player').evaluate(a=>a.pause());
    assert.equal(await page.locator('#player').evaluate(a=>a.paused),true);
    const duration=await page.locator('#player').evaluate(a=>a.duration);
    assert.ok(Math.abs(duration-records.get(id).session.duration)<=0.5);
    await page.locator('#player').evaluate(a=>{a.currentTime=30;});
    await page.waitForFunction(()=>{const a=document.querySelector('#player');return !a.seeking&&Math.abs(a.currentTime-30)<1;});
    await page.locator('#player').evaluate(a=>a.play());
    await page.waitForFunction(()=>document.querySelector('#player').currentTime>30.3);
    const middle=Math.floor(duration/2);
    await page.locator('#player').evaluate((a,t)=>{a.pause();a.currentTime=t;},middle);
    await page.waitForFunction(t=>{const a=document.querySelector('#player');return !a.seeking&&Math.abs(a.currentTime-t)<1;},middle);
    await page.locator('#player').evaluate(a=>a.play());
    await page.waitForFunction(t=>document.querySelector('#player').currentTime>t+0.3,middle);
    const nearEnd=Math.floor(duration)-10;
    await page.locator('#player').evaluate((a,t)=>{a.pause();a.currentTime=t;},nearEnd);
    await page.waitForFunction(t=>{const a=document.querySelector('#player');return !a.seeking&&Math.abs(a.currentTime-t)<1;},nearEnd);
    await page.locator('#player').evaluate(a=>a.play());
    await page.waitForFunction(t=>document.querySelector('#player').currentTime>t+0.3,nearEnd);
    await page.locator('#stop').click();
    assert.equal(await page.locator('#player').isVisible(),false);
    assert.equal(await page.locator('#player').getAttribute('src'),null);
    console.log('PASS:',name,id,'Chromium media clock, pause, early/middle/near-end seek and resume, stop',records.get(id).meta.etag);
   }
   // Use an isolated browser context with no prior audio fetches or media buffers.
   // Install the worker on a neutral shell before opening any protected player.
   await context.close();
   context=await browser.newContext({viewport,serviceWorkers:'allow'});
   await context.addCookies([{name:'kindelora_session',value:plus,domain:'127.0.0.1',path:'/api',httpOnly:true}]);
   page=await context.newPage();
   page.setDefaultTimeout(20000);
   page.setDefaultNavigationTimeout(30000);
   await page.goto(origin+'/offline.html');
   console.log('START:',name,'service-worker installation');
   await page.evaluate(async()=>{
    let timer;
    try{
     await Promise.race([
      (async()=>{const registration=await navigator.serviceWorker.register('/sw.js');
       if(registration.installing)registration.installing.addEventListener('statechange',()=>{console.log('Worker state:',registration.installing?.state);});
       await navigator.serviceWorker.ready;})(),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Service worker installation deadline; check precache assets')),20000);})
     ]);
    }finally{clearTimeout(timer);}
   });
   console.log('PASS:',name,'service-worker ready');
   for(const id of records.keys()){
    // Begin observing before navigation: Chromium can request and buffer the
    // complete short recording during the player's initialization, before Play.
    await page.goto(origin+'/offline.html');
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const before=audioOriginRequests;
    await page.goto(player(id));
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.waitForFunction(()=>!document.querySelector('#player').hidden);
    const hasPrivateCache=()=>page.evaluate(async()=>{for(const k of await caches.keys()){const c=await caches.open(k);for(const r of await c.keys())if(new URL(r.url).pathname.startsWith('/api/wellbeing/'))return true;}return false;});
    await page.locator('#player').evaluate(a=>a.play());
    await page.waitForFunction(()=>document.querySelector('#player').currentTime>0.3);
    await page.locator('#stop').click();
    assert.ok(audioOriginRequests>before,'Controlled playback did not reach origin');
    assert.equal(await hasPrivateCache(),false);
    const dropsBefore=droppedAudioRequests;
    apiTransportDown=true;
    try{
     const failure=await page.evaluate(async id=>{
      const r=await fetch('/api/wellbeing/audio?id='+id,{cache:'no-store'});
      return {status:r.status,cache:r.headers.get('cache-control'),body:await r.text()};
     },id);
     assert.ok(droppedAudioRequests>dropsBefore,'Origin transport failure not exercised');
     assert.equal(failure.status,503);
     assert.match(failure.cache||'',/no-store/);
     assert.equal(failure.body,'Wellbeing requires an online connection.');
     assert.equal(await hasPrivateCache(),false);
    }finally{apiTransportDown=false;}
    const recovery=await page.evaluate(async id=>{const r=await fetch('/api/wellbeing/audio?id='+id,{headers:{Range:'bytes=0-1023'},cache:'no-store'});return {status:r.status,length:(await r.arrayBuffer()).byteLength};},id);
    assert.deepEqual(recovery,{status:206,length:1024});
    assert.equal(await hasPrivateCache(),false);
    console.log('PASS:',name,id,'service-worker origin transport failure denial and recovery; private cache empty');
   }
  }finally{await context.close();}
 }
 console.log('PASS: loopback Chromium with real player, '+records.size+' exact unapproved candidate recordings and synthetic entitlements; no live Pages or installed PWA claim.');
}finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
