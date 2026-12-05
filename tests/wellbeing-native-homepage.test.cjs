const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const code=fs.readFileSync('assets/js/home-membership.mjs','utf8');
const categoryIds=['breathe','sleep','reset','meditate','daily-calm','soundscapes'];
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function setup(reply){
 const make=()=>({href:'',hidden:false,dataset:{},firstChild:{textContent:''},textContent:'',setAttribute(){},addEventListener(n,fn){this[n]=fn},click(){this.clicks=(this.clicks||0)+1}});
 const ids=Object.fromEntries(['wb-home-cta','wb-art-cta','wb-floating-cta','wb-membership-note','wellbeing-showcase','plus-monthly-choice','plus-annual-choice'].map(id=>[id,make()]));
 const cards=categoryIds.map(category=>Object.assign(make(),{dataset:{wbCategory:category}}));
 const plans=['monthly','annual'].map(plan=>Object.assign(make(),{dataset:{wbPlan:plan}}));
 const price=make(),events={};
 const document={hidden:false,getElementById:id=>ids[id],querySelector:()=>price,querySelectorAll:s=>s.includes('category')?cards:plans,addEventListener:(n,fn)=>events[n]=fn};
 const window={addEventListener:(n,fn)=>events[n]=fn};
 vm.runInNewContext(code,{document,window,fetch:reply,Set});
 return {ids,cards,plans,price,events,document};
}
test('native six-category showcase replaces the noninteractive artwork',()=>{
 const section=html.match(/<section id="wellbeing-showcase"[\s\S]*?(?=<section id="motivational-monday")/)[0];
 assert.doesNotMatch(section,/kindelora-premium-cx-hero\.png/);
 assert.equal((section.match(/data-wb-category=/g)||[]).length,6);
 for(const id of categoryIds)assert.match(section,new RegExp('data-wb-category="'+id+'"'));
 assert.match(section,/href="#plus-checkout-panel" data-wb-plan="monthly"/);
 assert.match(section,/href="#plus-checkout-panel" data-wb-plan="annual"/);
});
test('guest and unavailable entitlement never expose member destinations',async()=>{
 for(const data of [{available:true,entitled:false},{available:false,entitled:true},{}]){
  const m=setup(async()=>({ok:true,json:async()=>data}));await tick();
  assert.ok(m.cards.every(c=>c.href==='/#plus-checkout-panel'));
  assert.equal(m.price.hidden,false);
 }
});
test('verified PLUS gets all six category links and no promotional pricing',async()=>{
 const m=setup(async()=>({ok:true,json:async()=>({available:true,entitled:true})}));await tick();
 assert.ok(m.cards.every(c=>c.href==='/wellbeing/member-hub.html#wb-category-'+c.dataset.wbCategory));
 assert.equal(m.price.hidden,true);
 m.events.pagehide();
 assert.ok(m.cards.every(c=>c.href==='/#plus-checkout-panel'));
 assert.equal(m.price.hidden,false);
});
test('network failure leaves safe checkout destinations',async()=>{
 const m=setup(async()=>{throw Error('offline')});await tick();
 assert.ok(m.cards.every(c=>c.href==='/#plus-checkout-panel'));
 assert.equal(m.price.hidden,false);
});
test('both plan links delegate to existing choice controls only',()=>{
 const m=setup(async()=>({ok:false}));
 m.plans[0].click({button:0});m.plans[1].click({button:0});
 assert.equal(m.ids['plus-monthly-choice'].clicks,1);
 assert.equal(m.ids['plus-annual-choice'].clicks,1);
 m.plans[1].click({button:0,ctrlKey:true});
 assert.equal(m.ids['plus-annual-choice'].clicks,1);
});
test('stale entitlement response cannot restore member links after pagehide',async()=>{
 let resolve;const m=setup(()=>new Promise(r=>resolve=r));
 m.events.pagehide();
 resolve({ok:true,json:async()=>({available:true,entitled:true})});await tick();
 assert.ok(m.cards.every(c=>c.href==='/#plus-checkout-panel'));
 assert.equal(m.price.hidden,false);
});
