// Run: node --test tests/special-moments-calendar.test.cjs
// Tests are local-only and never transmit private occasion labels.
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const script=fs.readFileSync(path.join(__dirname,'..','special-moments-calendar.js'),'utf8');
const files=[];
// Freeze the member's local calendar date, independently of CI clock/time zone.
let today=[2026,11,7];
class FixedDate extends Date { constructor(...args){super(...(args.length?args:[...today,12,0,0]));} }
const ctx={window:{},crypto:{randomUUID:()=> '123e4567-e89b-42d3-a456-426614174000'},TextEncoder,Date:FixedDate,Blob,File:class{constructor(parts,name,options){this.parts=parts;this.name=name;this.type=options.type}},navigator:{},document:{body:{append(){}},createElement:()=>({click(){},remove(){}})},URL:{createObjectURL:b=>{files.push(b);return 'blob:test'},revokeObjectURL(){}},setTimeout:()=>{}};
vm.createContext(ctx);vm.runInContext(script,ctx);
async function download(item,reminder=0){ctx.window.KindeloraCalendar.download(item,reminder);return await files.pop().text();}
test('yearly all-day event is local and calendar compatible',async()=>{
 const data=await download({label:'Our anniversary',month:6,day:15});
 assert.match(data,/BEGIN:VCALENDAR\r\nVERSION:2.0\r\n/);
 assert.match(data,/DTSTART;VALUE=DATE:\d{4}0615\r\n/);
 assert.match(data,/RRULE:FREQ=YEARLY\r\n/);
 assert.match(data,/SUMMARY:Our anniversary\r\n/);
 assert.match(data,/END:VCALENDAR\r\n$/);
});
test('escapes event labels to prevent ICS field injection',async()=>{
 const data=await download({label:'Family, friends; together\\forever\nBEGIN:VALARM',month:1,day:1});
 assert.equal((data.match(/BEGIN:VEVENT/g)||[]).length,1);
 assert.equal((data.match(/(?:^|\r\n)BEGIN:VALARM(?:\r\n|$)/g)||[]).length,0);
 assert.match(data,/SUMMARY:Family\\, friends\\; together/);
});
test('rejects impossible calendar dates',()=>assert.throws(()=>ctx.window.KindeloraCalendar.download({label:'Invalid',month:4,day:31}),/Invalid date/));
test('supports Feb 29 without inventing a non-leap date',async()=>{
 const data=await download({label:'Leap birthday',month:2,day:29});
 assert.match(data,/DTSTART;VALUE=DATE:20280229\r\n/);
});
test('calendar export contains no automatic messaging or third-party recipient',async()=>{
 const data=await download({label:'Private occasion',month:10,day:10});
 assert.doesNotMatch(data,/ATTENDEE|ORGANIZER|mailto:|https:\/\/wa\.me/i);
});

test('starts today or the next actual annual occurrence, never an elapsed date',async()=>{
 assert.match(await download({label:'Today',month:12,day:7}),/DTSTART;VALUE=DATE:20261207\r\n/);
 assert.match(await download({label:'Yesterday',month:12,day:6}),/DTSTART;VALUE=DATE:20271206\r\n/);
 assert.match(await download({label:'New year',month:1,day:1}),/DTSTART;VALUE=DATE:20270101\r\n/);
});
test('leap-day skips non-leap century years',async()=>{
 today=[2096,2,1];
 try{
  const data=await download({label:'Leap birthday',month:2,day:29});
  assert.match(data,/DTSTART;VALUE=DATE:21040229\r\n/);
  assert.match(data,/DTEND;VALUE=DATE:21040301\r\n/);
 }finally{today=[2026,11,7];}
});
test('calendar alarm is explicit, allowed values only, default off',async()=>{
 const item={label:'Private occasion',month:12,day:25};
 assert.doesNotMatch(await download(item),/BEGIN:VALARM/);
 for(const days of [1,7,14,30]){
  const data=await download(item,days);
  assert.ok(data.includes('TRIGGER:-P'+days+'D\r\n'));
  assert.match(data,/ACTION:DISPLAY\r\n/);
 }
 assert.throws(()=>ctx.window.KindeloraCalendar.download(item,3),/Invalid reminder/);
});
