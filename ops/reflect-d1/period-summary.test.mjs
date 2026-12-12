import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summarizePeriod,createNarrationReview} from './period-summary.mjs';
const entries=[{entry:'b',day:'2026-12-12',text:'Fictional second.'},{entry:'a',day:'2026-12-07',text:'Fictional first.'},{entry:'c',day:null,text:'Undated'},{entry:'d',day:'2026-12-14',text:'Next week'},{entry:'e',day:'2027-01-01',text:'Next month'}];
const week=selected=>summarizePeriod(entries,{kind:'week',start:'2026-12-07',selected});
const month=selected=>summarizePeriod(entries,{kind:'month',start:'2026-12-01',selected});
test('weekly range counts only loaded entries',()=>{const r=week([]);assert.equal(r.end,'2026-12-13');assert.equal(r.entryCount,2);assert.equal(r.daysWritten,2);assert.equal(r.undatedCount,1);assert.equal(r.scope,'loaded_entries_only');assert.deepEqual(r.moments,[]);assert.ok(!r.narration.includes('Fictional first'));});
test('monthly view includes all loaded dates in month only',()=>{const r=month(['d','a']);assert.equal(r.end,'2026-12-31');assert.equal(r.entryCount,3);assert.deepEqual(r.moments,[{day:'2026-12-07',text:'Fictional first.'},{day:'2026-12-14',text:'Next week'}]);assert.ok(!r.narration.includes('Next month'));assert.ok(!r.narration.includes('Undated'));});
test('leap year month length',()=>assert.equal(summarizePeriod([],{kind:'month',start:'2024-02-01'}).end,'2024-02-29'));
test('invalid periods and outside selections rejected',()=>{assert.throws(()=>week(['d']));assert.throws(()=>month(['e']));assert.throws(()=>week(['a','a']));assert.throws(()=>summarizePeriod(entries,{kind:'month',start:'2026-12-02'}));assert.throws(()=>summarizePeriod(entries,{kind:'week',start:'2026-12-08'}));});
test('duplicate records and oversized narration rejected',()=>{assert.throws(()=>summarizePeriod([...entries,entries[0]],{kind:'month',start:'2026-12-01'}));assert.throws(()=>summarizePeriod([{entry:'a',day:'2026-12-01',text:'x'.repeat(20000)}],{kind:'month',start:'2026-12-01',selected:['a']}));});
test('selected words are preserved exactly without invented interpretation',()=>{const r=week(['a']);assert.ok(r.narration.includes('2026-12-07. Fictional first.'));assert.ok(!r.narration.includes('Fictional second.'));});
function fixture(){let report=week(['a']),unlocked=true;const c=createNarrationReview({getReport:()=>report,isUnlocked:()=>unlocked});return {c,change:()=>report=month(['a']),lock:()=>unlocked=false};}
test('separate review approval confirmation and single use',()=>{const {c}=fixture();assert.throws(()=>c.handoff(true));const text=c.review();assert.throws(()=>c.handoff(true));assert.throws(()=>c.approve(false));c.approve(true);assert.throws(()=>c.handoff(false));assert.equal(c.handoff(true),text);assert.throws(()=>c.handoff(true));});
test('report change and lock invalidate pending narration',()=>{const f=fixture();f.c.review();f.c.approve(true);f.change();assert.throws(()=>f.c.handoff(true));f.c.review();f.c.approve(true);f.lock();assert.throws(()=>f.c.handoff(true));assert.throws(()=>f.c.review());});
test('explicit lock clears pending narration',()=>{const {c}=fixture();c.review();c.approve(true);c.lock();assert.throws(()=>c.handoff(true));});
