import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogue,publishedSessions,seren} from './catalogue.mjs';
test('initial catalogue has 40 unique draft sessions',()=>{assert.equal(catalogue.length,40);assert.equal(new Set(catalogue.map(s=>s.id)).size,40);for(const [p,n] of Object.entries({breathe:10,sleep:15,reset:15})){assert.equal(catalogue.filter(s=>s.product===p).length,n);assert.deepEqual(publishedSessions(p),[])}});
test('draft content has no audio or approval and guide discloses AI',()=>{for(const s of catalogue){assert.equal(s.status,'draft');assert.equal(s.audio,null);assert.equal(s.reviewed,false);assert.equal(s.rightsVerified,false);assert.ok(s.minutes>0&&s.minutes<=15)}assert.match(seren.disclosure,/AI wellbeing guide/)});
