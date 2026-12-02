import test from 'node:test';
import assert from 'node:assert/strict';
import {narrationManifest} from './narration-manifest.mjs';
test('40 unique draft recording plans with positive cue windows',()=>{const rows=narrationManifest();assert.equal(rows.length,40);assert.equal(new Set(rows.map(x=>x.id)).size,40);for(const row of rows){assert.equal(row.reviewStatus,'draft');assert.equal(row.cues[0].at,0);assert.equal(row.cues.reduce((n,c)=>n+c.windowSeconds,0),row.duration);assert.ok(row.cues.every(c=>c.windowSeconds>0));assert.equal(row.audioKey,'approved/audio/'+row.id+'.mp3');}});

import {launchBatch} from './launch-batch.mjs';
test('launch batch uses Seren without inventing provider identity or approval',()=>{const rows=launchBatch();assert.equal(rows.length,9);assert.equal(rows.reduce((n,r)=>n+r.duration,0),41*60);for(const r of rows){assert.equal(r.voice,'Seren');assert.equal(r.provider,'Kokoro');assert.equal(r.providerVoice,'Heart');assert.equal(r.voiceId,'af_heart');assert.equal(r.speed,0.75);assert.equal(r.approved,false);assert.equal(r.commercialRightsVerified,false);assert.equal(r.reviewStatus,'draft');}});

import {minimumLaunchBatch} from './launch-batch.mjs';
test('minimum launch covers three categories and nine minutes without approval',()=>{const batch=minimumLaunchBatch();assert.deepEqual(batch.map(s=>s.id),['breathe-01','sleep-01','reset-01']);assert.equal(batch.reduce((n,s)=>n+s.duration,0),540);assert.ok(batch.every(s=>s.approved===false&&s.commercialRightsVerified===false));});
