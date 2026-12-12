import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validDay,encodeDated,decodeEntry,buildWeek} from './timeline.mjs';
const entries=[{entry:'b',day:'2026-12-12',text:'Second 🌿'},{entry:'a',day:'2026-12-07',text:'First'},{entry:'c',day:null,text:'Undated'},{entry:'d',day:'2026-12-14',text:'Next week'}];
test('calendar validation rejects rollover and malformed date',()=>{assert.equal(validDay('2024-02-29'),true);for(const d of ['2026-02-29','2026-12-32','2026-1-01',null])assert.equal(validDay(d),false);});
test('dated payload round trip is exact and malformed payload denied',()=>{assert.deepEqual(decodeEntry('d2_x',encodeDated('2026-12-12','A\n🌿')),{entry:'d2_x',day:'2026-12-12',text:'A\n🌿'});assert.throws(()=>decodeEntry('d2_x','plain'));assert.throws(()=>encodeDated('2026-12-12','x'.repeat(20000)));});
test('weekly review only uses loaded dated entries and selected exact text',()=>{assert.deepEqual(buildWeek(entries,'2026-12-07',['b']),{start:'2026-12-07',end:'2026-12-13',scope:'loaded_entries_only',entryCount:2,daysWritten:2,undatedCount:1,selected:[entries[0]]});});
test('no default excerpts and invalid selections rejected',()=>{assert.deepEqual(buildWeek(entries,'2026-12-07').selected,[]);assert.throws(()=>buildWeek(entries,'2026-12-07',['d']));assert.throws(()=>buildWeek(entries,'2026-12-08'));assert.throws(()=>buildWeek([...entries,entries[0]],'2026-12-07'));});
