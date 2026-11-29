import test from 'node:test';
import assert from 'node:assert/strict';
import { breathingFrame } from './session-engine.mjs';
test('inhale and exhale boundaries without holds', () => {
 assert.equal(breathingFrame(0).phase,'inhale');
 assert.equal(breathingFrame(2).progress,.5);
 assert.equal(breathingFrame(4).phase,'exhale');
 assert.equal(breathingFrame(6).progress,.5);
 assert.equal(breathingFrame(8).phase,'inhale');
});
test('completion and remaining time', () => {
 assert.equal(breathingFrame(119.5).remaining,1);
 assert.deepEqual(breathingFrame(120),{phase:'complete',progress:0,remaining:0});
});
test('reject invalid timing', () => {
 for(const elapsed of [-1,NaN,Infinity]) assert.throws(()=>breathingFrame(elapsed),RangeError);
 for(const config of [{inhale:0},{exhale:9},{duration:901},{duration:0}]) assert.throws(()=>breathingFrame(0,config),RangeError);
});
