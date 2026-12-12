import {test} from 'node:test';
import {createPrintReview} from './print-review.mjs';
async function runCases(factory){
 const results=[];const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error('Mismatch');};const yes=x=>{if(!x)throw Error('Assertion failed');};const rejects=fn=>{let failed=false;try{fn();}catch{failed=true;}yes(failed);};const test=(name,fn)=>{fn();results.push(name);};
 const selected=[{entry:'opaque123',day:'2026-12-07',text:'Fictional <script>memory</script> 🌿\nSecond line'}];
 const f=()=>{let unlocked=true,selection={kind:'week',start:'2026-12-07',end:'2026-12-13',selected:JSON.parse(JSON.stringify(selected)),other:'not selected confidential sample'};const r=factory({getSelection:()=>selection,isUnlocked:()=>unlocked});return {r,change:fn=>fn(selection),lock:()=>unlocked=false};};
 test('preview includes selected exact words without identifiers',()=>{const {r}=f();const d=r.review({title:'My Week'});eq(d.entries,[{day:selected[0].day,text:selected[0].text}]);yes(!JSON.stringify(d).includes('opaque123'));});
 test('export requires review, approval and separate confirmation',()=>{const {r}=f();rejects(()=>r.print(true));r.review({title:'My Week'});rejects(()=>r.print(true));rejects(()=>r.approve(false));r.approve(true);rejects(()=>r.print(false));yes(r.print(true).startsWith('<!doctype html>'));rejects(()=>r.print(true));});
 test('safe printable HTML preserves Unicode and escapes markup',()=>{const {r}=f();r.review({title:'<img src=x>',note:'A & B'});r.approve(true);const h=r.print(true);yes(h.includes('&lt;script&gt;memory&lt;/script&gt; 🌿\nSecond line'));yes(h.includes('&lt;img src=x&gt;'));yes(h.includes('A &amp; B'));yes(!h.includes('<script>')&&!h.includes('<img src=x>')&&!h.includes('not selected confidential sample')&&!h.includes('opaque123'));yes(h.includes('outside the private journal vault'));});
 test('selection changes invalidate approval',()=>{const {r,change}=f();r.review({title:'My Week'});r.approve(true);change(s=>s.selected[0].text='Changed');rejects(()=>r.print(true));rejects(()=>r.approve(true));});
 test('editing title or note requires fresh approval',()=>{const {r}=f();r.review({title:'First'});r.approve(true);r.review({title:'Second'});rejects(()=>r.print(true));});
 test('locking blocks export and clears pending approval',()=>{const {r,lock}=f();r.review({title:'First'});r.approve(true);lock();rejects(()=>r.print(true));rejects(()=>r.review({title:'Second'}));});
 test('explicit local lock discards pending document',()=>{const {r}=f();r.review({title:'First'});r.approve(true);r.lock();rejects(()=>r.print(true));});
 test('weekly range and selected dates validated',()=>{const {r,change}=f();change(s=>s.selected[0].day='2026-12-14');rejects(()=>r.review({title:'My Week'}));change(s=>{s.selected[0].day='2026-12-07';s.end='2026-12-14';});rejects(()=>r.review({title:'My Week'}));});
 test('keepsake preserves explicitly undated entries',()=>{const {r,change}=f();change(s=>{s.kind='story';s.selected[0].day=null;});r.review({title:'My Life Story'});r.approve(true);const h=r.print(true);yes(h.includes('MY LIFE STORY')&&h.includes('Undated'));});
 test('empty, duplicate and oversized selections rejected',()=>{const {r,change}=f();change(s=>s.selected=[]);rejects(()=>r.review({title:'First'}));change(s=>s.selected=[selected[0],selected[0]]);rejects(()=>r.review({title:'First'}));change(s=>s.selected=[{...selected[0],text:'x'.repeat(20001)}]);rejects(()=>r.review({title:'First'}));});
 test('invalid intermediate selection clears approval even after restoring original',()=>{const {r,change}=f();r.review({title:'First'});r.approve(true);change(s=>s.selected=[]);rejects(()=>r.print(true));change(s=>s.selected=selected);rejects(()=>r.print(true));});
 return results;
}
test('all 11 local print review contract cases',async()=>{if((await runCases(createPrintReview)).length!==11)throw Error('Incorrect case count');});
