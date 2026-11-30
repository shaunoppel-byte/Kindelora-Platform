import test from 'node:test';
import assert from 'node:assert/strict';
import {narrationManifest} from './narration-manifest.mjs';
test('40 unique draft recording plans with positive cue windows',()=>{const rows=narrationManifest();assert.equal(rows.length,40);assert.equal(new Set(rows.map(x=>x.id)).size,40);for(const row of rows){assert.equal(row.reviewStatus,'draft');assert.equal(row.cues[0].at,0);assert.equal(row.cues.reduce((n,c)=>n+c.windowSeconds,0),row.duration);assert.ok(row.cues.every(c=>c.windowSeconds>0));assert.equal(row.audioKey,'approved/audio/'+row.id+'.mp3');}});
