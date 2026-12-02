import test from 'node:test';
import assert from 'node:assert/strict';
import {createNarrationTimeline} from './narration-timeline.mjs';
const script={duration:30,cues:[[0,'Welcome'],[10,'Rest gently'],[20,'Return naturally']]};
test('emits each cue once',()=>{const t=createNarrationTimeline(script);assert.equal(t.advance(0)[0].text,'Welcome');assert.deepEqual(t.advance(1),[]);assert.equal(t.advance(10)[0].text,'Rest gently');assert.deepEqual(t.advance(10),[])});
test('pause and seek',()=>{const t=createNarrationTimeline(script);t.pause();assert.deepEqual(t.advance(10),[]);t.seek(20);t.resume();assert.equal(t.advance(20)[0].text,'Return naturally');assert.deepEqual(t.advance(30),[])});
test('suppresses stale cues and validates input',()=>{const t=createNarrationTimeline(script);assert.deepEqual(t.advance(15),[]);assert.equal(t.advance(21)[0].text,'Return naturally');assert.throws(()=>t.seek(-1),RangeError);assert.throws(()=>createNarrationTimeline({duration:5,cues:[[5,'late']]}),RangeError)});

test('reject missing opening cue and malformed cue tuples',()=>{for(const cues of [[],[[1,'Late']],['0x'],[[0,'Valid','extra']],[null]])assert.throws(()=>createNarrationTimeline({duration:60,cues}));});
