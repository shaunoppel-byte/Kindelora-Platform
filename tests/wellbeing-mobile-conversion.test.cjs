// The existing interactive content now renders on the public Experience Centre route; keep the original feature assertions.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('wellbeing/sanctuary-greeting.mjs','utf8').replace(/^import[^\n]+\n/gm,'');
let signature;
test.before(async()=>{signature=await import('../assets/js/signature-moment.mjs');});
class MorningDate extends Date{constructor(...args){super(...(args.length?args:[2026,11,5,8,0]));}}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function setup(fetch){
 const heading={textContent:''},events={};
 const document={hidden:false,getElementById:()=>heading,addEventListener:(n,fn)=>events[n]=fn};
 vm.runInNewContext(source,{document,window:{addEventListener:(n,fn)=>events[n]=fn},fetch,AbortController,Date:MorningDate,localMoment:signature.localMoment});
 return {heading,events,document};
}
const response=data=>({ok:true,json:async()=>data});
test('verified PLUS greeting uses preferred name and clears on pagehide',async()=>{
 const m=setup(async url=>response(url.endsWith('/access')?{available:true,entitled:true}:{preferred_name:'Alex'}));
 await tick();assert.equal(m.heading.textContent,'Good morning, Alex.');
 m.events.pagehide();assert.equal(m.heading.textContent,'Welcome to your sanctuary.');
});
test('denied access never requests private preferences',async()=>{
 let requests=[];const m=setup(async url=>{requests.push(url);return response({available:false,entitled:true});});
 await tick();assert.equal(requests.length,1);assert.equal(m.heading.textContent,'Welcome to your sanctuary.');
});
test('late preference response cannot reveal name after pagehide',async()=>{
 let resolve;
 const m=setup(async url=>url.endsWith('/access')?response({available:true,entitled:true}):new Promise(r=>resolve=r));
 await tick();m.events.pagehide();resolve(response({preferred_name:'Alex'}));await tick();
 assert.equal(m.heading.textContent,'Welcome to your sanctuary.');
});
test('invalid name or unavailable preferences retains generic greeting',async()=>{
 for(const data of [{preferred_name:'<Alex>'},{preferred_name:'x'.repeat(41)},{}]){
  const m=setup(async url=>response(url.endsWith('/access')?{available:true,entitled:true}:data));
  await tick();assert.equal(m.heading.textContent,'Welcome to your sanctuary.');
 }
});
test('shared mobile quick navigation contains real destinations and safe-area spacing',()=>{
 const home=fs.readFileSync('experience-centre-preview.html','utf8'),hub=fs.readFileSync('wellbeing/member-hub.html','utf8'),css=fs.readFileSync('assets/css/mobile-dock.css','utf8');
 for(const html of [home,hub]){
  assert.match(html,/<nav class="kc-mobile-dock" aria-label="Quick navigation">/);
  assert.match(html,/href="\/plus-account.html"/);
 }
 assert.match(home,/id="open-member-favourites"/);
 assert.match(hub,/id="personal-library"/);
 assert.match(css,/safe-area-inset-bottom/);
 assert.match(css,/position:static/);
 assert.match(home,/href="\/seren-sample.html">Listen to SEREN · Complimentary experience/);assert.match(home,/Prefer reading\? The text reflection above is always available\./);assert.match(home,/<details><summary>Begin your quiet moment<\/summary>/);
});
