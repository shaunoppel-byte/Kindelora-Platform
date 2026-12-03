import test from 'node:test';
import assert from 'node:assert/strict';
import {validSessionId,categoryOf,MAX_SESSIONS,categories} from './catalogue-policy.mjs';
test('six categories and legacy identifiers',()=>{assert.equal(Object.keys(categories).length,6);for(const id of ['breathe-10','sleep-15','reset-15','meditate-10','soundscapes-15','daily-calm-05'])assert.ok(validSessionId(id));assert.equal(categoryOf('daily-calm-05'),'daily-calm');assert.equal(MAX_SESSIONS,70);});
test('reject invalid identifiers',()=>{for(const id of ['../secret','sleep-16','breathe-00','daily-calm-06','soundscapes-16',null,42])assert.equal(validSessionId(id),false);});
