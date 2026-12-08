import test from 'node:test';
import assert from 'node:assert/strict';
import {findMoments} from './moment-discovery.mjs';
const a=[{id:'breathe-01',title:'Quiet morning',duration:180},{id:'sleep-01',title:'Moonlight',duration:601},{id:'reset-01',title:'Quiet pause',duration:300},{id:'meditate-01',title:'Awareness',duration:60}];
test('exact time limit combines with title/category and purpose',()=>{assert.deepEqual(findMoments(a,{query:'quiet',purpose:'calm',minutes:3}).map(s=>s.id),['breathe-01']);assert.deepEqual(findMoments(a,{query:'reset quiet',minutes:5}).map(s=>s.id),['reset-01']);assert.deepEqual(findMoments(a,{purpose:'rest',minutes:10}),[]);});
test('no invented sessions, invalid entries excluded, input unchanged',()=>{const before=JSON.stringify(a);assert.deepEqual(findMoments(a,{category:'sleep',purpose:'focus'}),[]);assert.deepEqual(findMoments([...a,{id:'fake',title:'Fake',duration:1}],{}),a);assert.equal(JSON.stringify(a),before);assert.deepEqual(findMoments([],{}),[]);});
test('unknown filters safely ignored',()=>assert.deepEqual(findMoments(a,{purpose:'constructor',category:'__proto__',minutes:999}),a));
