const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const moduleReady=import('../wellbeing/personal-library.mjs');
function storage(){const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
const key='kin-wb-personal-v1:'+'a'.repeat(64),other='kin-wb-personal-v1:'+'b'.repeat(64);
const moment=(seconds,day='2026-12-05',id='sleep-01')=>({type:'recordMoment',id,day,seconds});
test('journey history is explicit and requires opt-in',async()=>{
 const m=await moduleReady,s=storage();
 assert.throws(()=>m.changeLibrary(s,key,moment(30)));
 assert.equal(s.getItem(key),null);
 m.changeLibrary(s,key,{type:'enable'});assert.equal(m.readLibrary(s,key).journey,undefined);
 m.changeLibrary(s,key,moment(30));assert.equal(m.readLibrary(s,key).journey.length,1);
});
test('repeated saves of one session on the same day do not inflate totals',async()=>{
 const m=await moduleReady,s=storage();m.changeLibrary(s,key,{type:'enable'});
 for(const n of [30,60,45])m.changeLibrary(s,key,moment(n));
 m.changeLibrary(s,key,moment(120,'2026-12-04'));
 assert.deepEqual(m.journeySummary(m.readLibrary(s,key).journey),{moments:2,seconds:180,days:2});
});
test('journey rejects invalid dates, IDs and durations',async()=>{
 const m=await moduleReady,s=storage();m.changeLibrary(s,key,{type:'enable'});
 for(const x of [moment(0),moment(Infinity),moment(30,'2026-02-31'),moment(30,'2026-12-05','invalid')])assert.throws(()=>m.changeLibrary(s,key,x));
});
test('journey history can be cleared independently of favourites and is isolated by account',async()=>{
 const m=await moduleReady,s=storage();m.changeLibrary(s,key,{type:'enable'});
 m.changeLibrary(s,key,{type:'toggle',id:'sleep-01'});m.changeLibrary(s,key,moment(90));
 assert.equal(m.readLibrary(s,other).journey,undefined);
 m.changeLibrary(s,key,{type:'clearJourney'});
 assert.deepEqual(m.readLibrary(s,key),{enabled:true,favourites:['sleep-01'],resume:null});
});
test('journey summary bounds malformed and oversized records',async()=>{
 const m=await moduleReady;
 const data=Array.from({length:100},(_,i)=>({id:'sleep-01',day:new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10),seconds:60}));
 assert.deepEqual(m.journeySummary(data),{moments:90,seconds:5400,days:90});
 assert.deepEqual(m.journeySummary([{id:'sleep-01',day:'bad',seconds:10}]),{moments:0,seconds:0,days:0});
});
test('player uses actual played ranges, explicit resume link and retains private lifecycle safeguards',()=>{
 const p=fs.readFileSync('wellbeing/private-player.mjs','utf8'),h=fs.readFileSync('wellbeing/member-hub.mjs','utf8');
 assert.match(p,/audio\.played\.end\(i\)-audio\.played\.start\(i\)/);
 assert.match(p,/fresh=await verifiedLibraryKey/);assert.match(p,/if\(document\.hidden\)end\(\)/);
 assert.match(p,/params\.get\('resume'\)==='1'/);
 assert.match(h,/\&resume=1/);assert.match(h,/clearJourney/);
 assert.match(p,/skip\(-15\)/);assert.match(p,/skip\(15\)/);
});
