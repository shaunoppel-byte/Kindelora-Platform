const test=require('node:test');
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const fs=require('node:fs');
const moduleReady=import('../wellbeing/personal-library.mjs');
function storage(){const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
const response=(memberId,extra={})=>async()=>({ok:true,json:async()=>({authenticated:true,plus:true,memberId,...extra})});
const key=(m,id,extra)=>m.verifiedLibraryKey({fetcher:response(id,extra),cryptoImpl:webcrypto});
test('only authenticated PLUS identity can create an account-scoped key',async()=>{
 const m=await moduleReady;
 const a=await key(m,'member-a'),b=await key(m,'member-b');
 assert.notEqual(a,b);assert.equal(a,await key(m,'member-a'));assert.ok(!a.includes('member-a'));
 for(const extra of [{authenticated:false},{plus:false},{memberId:''}])await assert.rejects(key(m,'member-a',extra));
});
test('nothing is stored before explicit opt-in',async()=>{
 const m=await moduleReady,k=await key(m,'a'),store=storage();
 assert.equal(m.readLibrary(store,k).enabled,false);
 assert.throws(()=>m.changeLibrary(store,k,{type:'toggle',id:'sleep-01'}));
 assert.equal(store.getItem(k),null);
});
test('favourites and position remain isolated between accounts and clear completely',async()=>{
 const m=await moduleReady,a=await key(m,'a'),b=await key(m,'b'),store=storage();
 m.changeLibrary(store,a,{type:'enable'});
 m.changeLibrary(store,a,{type:'toggle',id:'sleep-01'});
 m.changeLibrary(store,a,{type:'resume',id:'sleep-01',seconds:42});
 assert.deepEqual(m.readLibrary(store,a),{enabled:true,favourites:['sleep-01'],resume:{id:'sleep-01',seconds:42}});
 assert.deepEqual(m.readLibrary(store,b),{enabled:false,favourites:[],resume:null});
 m.changeLibrary(store,a,{type:'clear'});assert.equal(store.getItem(a),null);
});
test('malformed stored values and invalid actions fail closed',async()=>{
 const m=await moduleReady,k=await key(m,'a'),store=storage();
 store.setItem(k,'{');assert.equal(m.readLibrary(store,k).enabled,false);
 store.setItem(k,JSON.stringify({enabled:true,favourites:['sleep-01','sleep-01','unreleased-invalid'],resume:{id:'sleep-01',seconds:-2}}));
 assert.deepEqual(m.readLibrary(store,k),{enabled:true,favourites:['sleep-01'],resume:null});
 assert.throws(()=>m.changeLibrary(store,k,{type:'resume',id:'sleep-01',seconds:Infinity}));
 assert.throws(()=>m.readLibrary(store,'other-key'));
});
test('player and hub verify identity before writes and preserve lifecycle closure',()=>{
 const player=fs.readFileSync('wellbeing/private-player.mjs','utf8'),hub=fs.readFileSync('wellbeing/member-hub.mjs','utf8');
 for(const s of [player,hub]){assert.match(s,/fresh=await verifiedLibraryKey/);assert.match(s,/fresh!==key/);}
 assert.match(player,/function end\(\)\{cancelTimer\(\);clearReading\(\);clearPersonal\(\)/);
 assert.match(player,/if\(document\.hidden\)end\(\)/);
 assert.match(hub,/function clear\(\)\{showAccessAction\(null\);resetPersonal\(\)/);
});
