import {test} from 'node:test';
import assert from 'node:assert/strict';
import {suggestDigest} from './reflection-digest.mjs';
const row=(entry,day,text)=>({entry,day,text});
const report=selected=>({kind:'month',selected});
test('exact complete paragraph only, explicit omission and date coverage',()=>{const r=suggestDigest(report([row('a','2026-12-01','I did not feel ready. I stayed home.\n\nLater I rested.'),row('b','2026-12-01','Same day.'),row('c','2026-12-02','A café 🌿.'),row('d','2026-12-03','x'.repeat(401))]));assert.deepEqual(r.passages.map(e=>e.text),['I did not feel ready. I stayed home.','A café 🌿.']);assert.equal(r.omittedCount,2);assert.equal(r.scope,'selected_loaded_entries_only');assert.ok(!r.text.includes('Later I rested'));});
test('no default invented text and no truncation for oversized paragraph',()=>{assert.equal(suggestDigest(report([])).text,'');assert.equal(suggestDigest(report([row('a','2026-12-01','x'.repeat(401))])).text,'');});
test('bounded draft length and duplicate source rejection',()=>{const rows=Array.from({length:10},(_,i)=>row('id'+i,'2026-12-'+String(i+1).padStart(2,'0'),'x'.repeat(390)));const r=suggestDigest(report(rows));assert.ok(r.text.length<=1600);assert.ok(r.passages.length<=4);assert.throws(()=>suggestDigest(report([rows[0],rows[0]])));});
