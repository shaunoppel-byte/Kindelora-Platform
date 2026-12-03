import test from 'node:test';
import assert from 'node:assert/strict';
import {fallbackPlans} from './combined-fallback-plans.mjs';
import {validSessionId} from './catalogue-policy.mjs';
import {createNarrationTimeline} from './narration-timeline.mjs';
test('combined launch original fallbacks remain draft-only, cue-aligned and bounded',()=>{
 assert.deepEqual(fallbackPlans.map(x=>x.id),['meditate-01','daily-calm-01']);
 for(const p of fallbackPlans){
  assert.ok(validSessionId(p.id));assert.equal(p.approved,false);assert.equal(p.commercialRightsVerified,false);
  assert.equal(p.voiceId,'af_heart');assert.equal(p.speed,0.75);assert.equal(p.duration,120);
  assert.equal(p.cues.reduce((n,c)=>n+c.windowSeconds,0),120);
  assert.ok(p.cues.every(c=>c.windowSeconds===15&&c.text.split(/\s+/).length<=26));
  createNarrationTimeline({duration:p.duration,cues:p.cues.map(c=>[c.at,c.text])});
 }
});