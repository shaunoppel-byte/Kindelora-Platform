import test from 'node:test';
import assert from 'node:assert/strict';
import {approvedSession,onRequestGet} from '../functions/api/wellbeing/catalogue.js';
const entry={id:'breathe-01',title:'Calm',duration:120};
const valid={...entry,approved:true,cues:[[0,'Welcome'],[30,'Rest']]};
test('only matching approved payload with valid cues is listed',()=>{
 assert.equal(approvedSession(valid,entry),true);
 for(const change of [{approved:false},{id:'sleep-01'},{title:'Other'},{duration:121},{cues:[]},{cues:[[120,'Late']]},{cues:[[20,'A'],[10,'B']]},{cues:[[0,' ']]}])assert.equal(approvedSession({...valid,...change},entry),false);
});
test('disabled release never accesses private catalogue storage',async()=>{
 const response=await onRequestGet({request:new Request('https://example.test/api/wellbeing/catalogue'),env:{WELLBEING_PRIVATE:{get(){throw new Error('unexpected read')}}}});
 assert.equal(response.status,503);
 assert.equal((await response.json()).entitled,false);
});
