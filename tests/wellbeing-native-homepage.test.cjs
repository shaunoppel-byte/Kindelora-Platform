// The existing interactive content now renders on the public Experience Centre route; keep the original feature assertions.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('experience-centre-preview.html','utf8');
const code=fs.readFileSync('assets/js/home-membership.mjs','utf8');
const categoryIds=['breathe','sleep','reset','meditate','daily-calm','soundscapes'];
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function setup(reply){
 const make=()=>({href:'',hidden:false,dataset:{},firstChild:{textContent:''},textContent:'',attrs:{},classList:{toggle(name,on){this[name]=on}},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},addEventListener(n,fn){this[n]=fn},click(){this.clicks=(this.clicks||0)+1}});
 const ids=Object.fromEntries(['wb-home-cta','wb-art-cta','wb-free-first','wb-free-note','wb-hero-explore','wb-floating-cta','wb-membership-note','wellbeing-showcase','plus-monthly-choice','plus-annual-choice'].map(id=>[id,make()]));
 const free=ids['wb-free-first'],art=ids['wb-art-cta'];
 const actions={children:[free,art],get firstElementChild(){return this.children[0]},insertBefore(first,second){this.children=this.children.filter(x=>x!==first);this.children.splice(this.children.indexOf(second),0,first);}};
 free.parentElement=art.parentElement=actions;
 const discovery=make();ids['wb-hero-explore'].parentElement=discovery;
 const cards=categoryIds.map(category=>Object.assign(make(),{dataset:{wbCategory:category}}));
 const plans=['monthly','annual'].map(plan=>Object.assign(make(),{dataset:{wbPlan:plan}}));
 const price=make(),events={};
 const document={hidden:false,getElementById:id=>ids[id],querySelector:()=>price,querySelectorAll:s=>s.includes('category')?cards:plans,addEventListener:(n,fn)=>events[n]=fn};
 const window={addEventListener:(n,fn)=>events[n]=fn};
 vm.runInNewContext(code,{document,window,fetch:reply,Set});
 return {ids,cards,plans,price,events,document,actions,discovery};
}
test('native six-category showcase replaces the noninteractive artwork',()=>{
 const section=html.match(/<section id="wellbeing-showcase"[\s\S]*?(?=<section id="motivational-monday")/)[0];
 assert.doesNotMatch(section,/kindelora-premium-cx-hero\.png/);
 assert.equal((section.match(/data-wb-category=/g)||[]).length,6);
 for(const id of categoryIds)assert.match(section,new RegExp('data-wb-category="'+id+'"'));
 assert.match(section,/href="\/plus-checkout\.html\?plan=monthly" data-wb-plan="monthly"/);
 assert.match(section,/href="\/plus-checkout\.html\?plan=annual" data-wb-plan="annual"/);
});
test('guest and unavailable entitlement never expose member destinations',async()=>{
 for(const data of [{available:true,entitled:false},{available:false,entitled:true},{}]){
  const m=setup(async()=>({ok:true,json:async()=>data}));await tick();
  assert.ok(m.cards.every(c=>c.href==='/discover-plus.html'));
  assert.equal(m.price.hidden,false);
 }
});
test('verified PLUS gets all six category links and no promotional pricing',async()=>{
 const m=setup(async()=>({ok:true,json:async()=>({available:true,entitled:true})}));await tick();
 assert.ok(m.cards.every(c=>c.href==='/wellbeing/member-hub.html#wb-category-'+c.dataset.wbCategory));
 assert.equal(m.price.hidden,true);
 m.events.pagehide();
 assert.ok(m.cards.every(c=>c.href==='/discover-plus.html'));
 assert.equal(m.price.hidden,false);
});
test('network failure leaves safe checkout destinations',async()=>{
 const m=setup(async()=>{throw Error('offline')});await tick();
 assert.ok(m.cards.every(c=>c.href==='/discover-plus.html'));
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
 assert.ok(m.cards.every(c=>c.href==='/discover-plus.html'));
 assert.equal(m.price.hidden,false);
});

test('mobile member-first ordering matches keyboard order and removes guest wording, restores on pagehide',async()=>{const m=setup(async()=>({ok:true,json:async()=>({available:true,entitled:true})}));await tick();const f=m.ids['wb-free-first'],a=m.ids['wb-art-cta'];assert.equal(m.actions.children[0],a);assert.equal(a.href,'/wellbeing/member-hub.html');assert.equal(a.classList.secondary,false);assert.equal(f.textContent,'Read a quiet reflection');assert.equal(f.classList.secondary,true);assert.equal(m.ids['wb-free-note'].hidden,true);assert.equal(m.discovery.hidden,true);assert.equal(f.attrs['aria-describedby'],undefined);m.events.pagehide();assert.equal(m.actions.children[0],f);assert.equal(f.textContent,'Find a free quiet moment');assert.equal(a.href,'/discover-plus.html');assert.equal(m.ids['wb-free-note'].hidden,false);assert.equal(f.attrs['aria-describedby'],'wb-free-note');assert.equal(m.discovery.hidden,false);});
test('guest note is explicitly associated with free reflection and primary member link retains safe default',()=>{assert.match(html,/id="wb-free-first" aria-describedby="wb-free-note"/);assert.match(html,/id="wb-free-note">Free text reflection · No account needed/);assert.match(html,/id="wb-art-cta" href="\/discover-plus\.html"/);assert.match(fs.readFileSync("discover-plus.html","utf8"),/href="\/plus-checkout\.html\?plan=monthly"/);assert.match(fs.readFileSync("plus-checkout.html","utf8"),/id="checkout-submit"[^>]*disabled/);});
