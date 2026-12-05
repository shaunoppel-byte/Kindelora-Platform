import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeAdditive} from './plan-additive-release.mjs';
import {targets} from './content-readiness.mjs';
const item=id=>({id,title:'Session '+id,duration:120,approved:true});
const cat=ids=>({approved:true,sessions:ids.map(item)});
test('additive batch preserves all baseline entries and ordering without mutation',()=>{
 const base=cat(['breathe-01','sleep-01','reset-01','meditate-01','daily-calm-01','soundscapes-01']);
 const batch=cat(['sleep-02','soundscapes-02']);
 const original=JSON.stringify(base);
 const result=mergeAdditive(base,batch);
 assert.equal(JSON.stringify(base),original);
 assert.deepEqual(result.catalogue.sessions.slice(0,6),base.sessions);
 assert.equal(result.catalogue.sessions.length,8);
 assert.equal(result.targetTotal,60);assert.equal(result.remaining,52);
 assert.equal(result.counts.sleep.added,1);
});
test('existing session collisions, duplicate IDs and invalid metadata fail closed',()=>{
 const base=cat(['sleep-01']);
 for(const batch of [cat(['sleep-01']),cat(['sleep-02','sleep-02']),cat(['sleep-99']),{approved:false,sessions:[item('sleep-02')]}, {approved:true,sessions:[{...item('sleep-02'),duration:0}]}])assert.throws(()=>mergeAdditive(base,batch));
});
test('legacy slots do not offset another category target',()=>{
 const base=cat(Array.from({length:15},(_,i)=>'sleep-'+String(i+1).padStart(2,'0')));
 const r=mergeAdditive(base,cat(['breathe-01']));
 assert.equal(r.counts.sleep.remaining,0);
 assert.equal(r.counts.breathe.remaining,9);
 assert.equal(r.remaining,49);
 assert.equal(Object.values(targets).reduce((a,b)=>a+b,0),60);
});
test('each approved target can be met without replacing existing IDs',()=>{
 const ids=Object.entries(targets).flatMap(([category,count])=>Array.from({length:count},(_,i)=>category+'-'+String(i+1).padStart(2,'0')));
 const r=mergeAdditive(cat(ids.slice(0,6)),cat(ids.slice(6)));
 assert.equal(r.remaining,0);assert.equal(r.catalogue.sessions.length,60);
});
