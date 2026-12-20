const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('sw.js','utf8');
function setup({offline=true,cached=true}={}){
 const events={},matched=[],deleted=[],fetched=[],precached=[];
 const removed=[];
 const cache={
  keys:async()=>['/index.html','/wellbeing/reflect-journal.html','/assets/js/reflect-journal.js?v=old'].map(path=>new Request('https://kindelora.pages.dev'+path)),
  delete:async request=>{removed.push(new URL(request.url).pathname);return true;},
  match:async path=>{matched.push(path);return cached&&path==='/offline.html'?{text:async()=>'<h1>A little pause.</h1>'}:null;},addAll:async paths=>precached.push(...paths)};
 const caches={open:async()=>cache,keys:async()=>['kindelora-launch-v31','kindelora-launch-v32','kindelora-launch-v33','kindelora-launch-v34','kindelora-launch-v35','kindelora-launch-v36','kindelora-launch-v37','unknown-legacy-cache'],delete:async key=>deleted.push(key)};
 const self={location:{origin:'https://kindelora.pages.dev'},addEventListener:(n,fn)=>events[n]=fn,skipWaiting:()=>{},clients:{claim:()=>{}}};
 vm.runInNewContext(source,{self,caches,URL,Response,fetch:async(req,opts)=>{fetched.push({req,opts});if(offline)throw Error('offline');return new Response('network');}});
 async function request(path,mode='navigate',destination='document'){
  let promise;events.fetch({request:{url:'https://kindelora.pages.dev'+path,method:'GET',mode,destination,headers:{has:()=>false}},respondWith:p=>promise=p});
  return promise?await promise:null;
 }
 async function lifecycle(name){let p;events[name]({waitUntil:value=>p=value});await p;}
 return {request,lifecycle,removed,matched,deleted,fetched,precached};
}
test('offline navigation preserves unavailable status instead of substituting homepage',async()=>{
 const m=setup();
 for(const path of ['/','/discover-products.html','/discover-plus.html','/experience-centre-preview.html','/plus-account.html','/wellbeing/member-hub.html','/wellbeing/private-player.html?session=sleep-01']){
  const r=await m.request(path);assert.equal(r.status,503);assert.match(await r.text(),/A little pause/);assert.equal(r.headers.get('cache-control'),'no-store');
 }
 assert.ok(!m.matched.includes('/index.html'));
});
test('offline cache miss still yields honest unavailable response',async()=>{
 const r=await setup({cached:false}).request('/');assert.equal(r.status,503);assert.match(await r.text(),/Reconnect/);
});
test('private audio, protected assets and encoded paths fail closed',async()=>{
 const m=setup();
 assert.equal((await m.request('/api/wellbeing/audio?id=sleep-01','cors','audio')).status,503);
 assert.equal((await m.request('/assets/premium/test.mp3','cors','audio')).status,403);
 assert.equal((await m.request('/%252fprivate')).status,400);
 assert.equal((await m.request('/wellbeing/personal-library.mjs','cors','script')).status,503);
 assert.equal(m.matched.length,0);
});
test('existing server-owned checkout and member APIs are not intercepted',async()=>{
 const m=setup();for(const path of ['/api/plus/checkout','/api/plus/status','/api/member/me','/api/member/entitlement'])assert.equal(await m.request(path,'cors',''),null);
});
test('online navigation remains network first and activation purges stale versions',async()=>{
 const m=setup({offline:false});
 assert.equal(await (await m.request('/wellbeing/member-hub.html')).text(),'network');
 assert.equal(m.fetched[0].opts.cache,'no-store');
 await m.lifecycle('install');assert.ok(m.precached.includes('/offline.html'));assert.ok(m.precached.includes('/assets/js/offline-retry.js'));
 await m.lifecycle('activate');
 assert.deepEqual(m.removed.sort(),['/assets/js/reflect-journal.js','/wellbeing/reflect-journal.html']);
 assert.ok(m.deleted.includes('kindelora-launch-v31'));assert.ok(m.deleted.includes('kindelora-launch-v32'));assert.ok(m.deleted.includes('kindelora-launch-v33'));assert.ok(m.deleted.includes('unknown-legacy-cache'));assert.ok(m.deleted.includes('kindelora-launch-v34'));assert.ok(m.deleted.includes('kindelora-launch-v35'));assert.ok(m.deleted.includes('kindelora-launch-v36'));assert.ok(!m.deleted.includes('kindelora-launch-v37'));
});
test('manifest preserves original identity and declares a distinct maskable icon',()=>{
 const m=JSON.parse(fs.readFileSync('manifest.webmanifest','utf8'));
 assert.equal(m.id,'/');assert.equal(m.start_url,'/');assert.equal(m.display,'standalone');
 assert.ok(m.icons.some(i=>i.src==='/icon.svg'&&i.purpose==='any'));
 const mask=m.icons.find(i=>i.purpose==='maskable');assert.ok(mask);assert.ok(fs.existsSync(mask.src.slice(1)));
 assert.ok(m.shortcuts.some(i=>i.url==='/#wellbeing-showcase'));
});

test('all additive Wellbeing modules and extensionless private routes are network-only, never stale cache fallback',async()=>{const m=setup();for(const name of ['moment-discovery','guided-journeys','player-comfort','listening-collections']){const r=await m.request('/wellbeing/'+name+'.mjs','cors','script');assert.equal(r.status,503);assert.equal(r.headers.get('cache-control'),'no-store');}assert.equal(m.matched.length,0);for(const name of ['listening-collections','member-hub','private-player']){const r=await m.request('/wellbeing/'+name);assert.equal(r.status,503);assert.equal(r.headers.get('cache-control'),'no-store');}assert.ok(m.matched.every(x=>x==='/offline.html'));const online=setup({offline:false});for(const name of ['moment-discovery.mjs','guided-journeys.mjs','player-comfort.mjs','listening-collections.mjs','listening-collections.html']){assert.equal(await (await online.request('/wellbeing/'+name,'cors','script')).text(),'network');}assert.ok(online.fetched.every(x=>x.opts.cache==='no-store'));});

test('REFLECT routes are network-only, with honest offline status and no precache',async()=>{const offline=setup();const online=setup({offline:false});for(const path of ['/wellbeing/reflect','/wellbeing/reflect.html','/wellbeing/reflect-keepsake','/wellbeing/reflect-keepsake.html']){const r=await offline.request(path);assert.equal(r.status,503);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(await (await online.request(path)).text(),'network');}assert.ok(offline.matched.every(x=>x==='/offline.html'));assert.ok(online.fetched.every(x=>x.opts.cache==='no-store'));await online.lifecycle('install');assert.ok(online.precached.every(x=>!x.includes('reflect')));});
