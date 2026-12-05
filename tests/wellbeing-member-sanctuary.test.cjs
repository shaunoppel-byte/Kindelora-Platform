const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
let signature;
test.before(async()=>{signature=await import('../assets/js/signature-moment.mjs');});
class MorningDate extends Date{constructor(...args){super(...(args.length?args:[2026,11,5,8,0]));}}
const source=fs.readFileSync('wellbeing/member-hub.mjs','utf8').replace(/^import[^\n]+\n/gm,'');
const cats={breathe:'BREATHE',sleep:'SLEEP',reset:'RESET',meditate:'MEDITATE',soundscapes:'SOUNDSCAPES','daily-calm':'DAILY CALM'};
const items=[{id:'breathe-01',title:'Quiet breath',duration:120},{id:'sleep-01',title:'Gentle night',duration:300},{id:'daily-calm-01',title:'Morning moment',duration:60}];
function node(){return {hidden:true,value:'',dataset:{},children:[],textContent:'',append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},addEventListener(n,f){this[n]=f},focus(){},scrollIntoView(){}};}
function setup({allowed=true,fail=false,hash='',data=items,gate}={}){
 const ids=Object.fromEntries(['availability','sessions','library-tools','daily-feature','wb-search','wb-filter','session-count','wb-clear','wb-access-action','wb-access-link','wb-retry-action','wb-retry'].map(x=>[x,node()]));
 const jumps=Object.keys(cats).map(x=>Object.assign(node(),{dataset:{wbJump:x}}));
 const events={};const document={hidden:false,getElementById:x=>ids[x],querySelectorAll:()=>jumps,createElement:()=>node(),addEventListener:(n,f)=>events[n]=f};
 let requests=[];
 const fetch=async url=>{requests.push(url);if(url.endsWith('/access'))return gate?gate:{ok:allowed,status:allowed?200:403,json:async()=>({available:allowed,entitled:allowed})};if(fail)throw Error('offline');const cat=url.split('=')[1];return {ok:true,json:async()=>({ok:true,sessions:data.filter(s=>s.id.slice(0,-3)===cat)})};};
 vm.runInNewContext(source,{document,window:{addEventListener:(n,f)=>events[n]=f},location:{hash},fetch,AbortController,Date:MorningDate,localMoment:signature.localMoment,chooseMoment:signature.chooseMoment,MAX_SESSIONS:70,categories:cats,validSessionId:id=>/^(breathe|sleep|reset|meditate|soundscapes|daily-calm)-\d\d$/.test(id),categoryOf:id=>typeof id==='string'?id.slice(0,-3):null});
 return {ids,jumps,events,requests,document};
}
test('denied gate never fetches catalogue or exposes discovery',async()=>{const m=setup({allowed:false});await tick();assert.equal(m.requests.length,1);assert.equal(m.ids.sessions.hidden,true);assert.equal(m.ids['daily-feature'].hidden,true);assert.equal(m.ids['wb-access-action'].hidden,false);assert.equal(m.ids['wb-access-link'].href,'/#plus-checkout-panel');assert.equal(m.ids['wb-retry-action'].hidden,true);});
test('released member catalogue supports search and category links',async()=>{const m=setup();await tick();assert.equal(m.ids.sessions.hidden,false);assert.equal(m.ids['session-count'].textContent,'3 of 3 released sessions');assert.equal(m.ids['daily-feature'].children[1].textContent,'Quiet breath');m.ids['wb-search'].value='quiet';m.ids['wb-search'].input();assert.equal(m.ids['session-count'].textContent,'1 of 3 released sessions');m.jumps.find(j=>j.dataset.wbJump==='sleep').click();assert.equal(m.ids['wb-filter'].value,'sleep');assert.equal(m.ids['session-count'].textContent,'1 of 3 released sessions');});
test('deep link filters to matching verified category',async()=>{const m=setup({hash:'#wb-category-sleep'});await tick();assert.equal(m.ids['wb-filter'].value,'sleep');assert.equal(m.ids['session-count'].textContent,'1 of 3 released sessions');});
test('pagehide clears released metadata and discovery controls',async()=>{const m=setup();await tick();m.events.pagehide();assert.equal(m.ids.sessions.hidden,true);assert.equal(m.ids.sessions.children.length,0);assert.equal(m.ids['daily-feature'].children.length,0);assert.ok(m.jumps.every(j=>j.hidden));assert.equal(m.ids['wb-access-action'].hidden,true);});
test('failed or duplicate catalogue fails closed',async()=>{for(const opts of [{fail:true},{data:[items[0],items[0]]}]){const m=setup(opts);await tick();assert.equal(m.ids.sessions.hidden,true);assert.equal(m.ids['library-tools'].hidden,true);}});
test('player timer is bounded and clears on end without weakening visibility closure',()=>{const s=fs.readFileSync('wellbeing/private-player.mjs','utf8');assert.match(s,/\[5,10,15,30\]\.includes\(minutes\)/);assert.match(s,/function end\(\)\{cancelTimer\(\)/);assert.match(s,/if\(document\.hidden\)end\(\)/);assert.match(s,/loadPrivateSession\(id/);assert.match(s,/audio\.removeAttribute\('src'\)/);});

test('unauthenticated access offers sign-in without revealing a catalogue',async()=>{const m=setup({gate:{ok:false,status:401}});await tick();assert.equal(m.requests.length,1);assert.equal(m.ids.sessions.hidden,true);assert.equal(m.ids['wb-access-action'].hidden,false);assert.equal(m.ids['wb-access-link'].href,'/plus-account.html#login');m.events.pagehide();assert.equal(m.ids['wb-access-action'].hidden,true);});

test('temporary catalogue failure provides retry without bypassing the gate',async()=>{const m=setup({fail:true});await tick();assert.equal(m.ids.sessions.hidden,true);assert.equal(m.ids['wb-retry-action'].hidden,false);const previous=m.requests.length;m.ids['wb-retry'].click();await tick();assert.ok(m.requests.length>previous);assert.equal(m.requests[previous],'/api/wellbeing/access');assert.equal(m.ids.sessions.hidden,true);m.events.pagehide();assert.equal(m.ids['wb-retry-action'].hidden,true);});
