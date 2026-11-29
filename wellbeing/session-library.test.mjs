import test from 'node:test';
import assert from 'node:assert/strict';
import {draftLibrary,previewSessions,previewSession} from './session-library.mjs';
import {publishedSessions} from './catalogue.mjs';
test('all forty drafts have valid durations and unique IDs',()=>{assert.equal(draftLibrary.length,40);assert.equal(new Set(draftLibrary.map(s=>s.id)).size,40);for(const s of draftLibrary){assert.equal(s.script.duration,s.minutes*60);assert.equal(s.script.cues[0][0],0);assert.ok(s.script.cues.at(-1)[0]<s.script.duration);}});
test('product counts and publication isolation',()=>{for(const [p,n] of [['breathe',10],['sleep',15],['reset',15]]){assert.equal(previewSessions(p).length,n);assert.deepEqual(publishedSessions(p),[]);}assert.equal(previewSession('unknown'),null);assert.equal(previewSession('sleep-01').minutes,5);});
