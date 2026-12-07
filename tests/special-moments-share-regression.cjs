const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const source=fs.readFileSync('special-moments-kindness-card.js','utf8');const ui=fs.readFileSync('special-moments.js','utf8');const html=fs.readFileSync('special-moments.html','utf8');
const calls={share:[],downloads:0};class FileMock{constructor(parts,name,opts){this.name=name;this.type=opts.type;this.size=parts.reduce((n,p)=>n+(p.size||1),0)}}
const canvas=()=>({width:0,height:0,getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})}, {get:(o,k)=>k in o?o[k]:()=>{}}),toBlob(cb){cb({size:100,type:'image/png'})}});
const context={window:{},navigator:{canShare:()=>true,share:(p)=>{calls.share.push(p);return Promise.resolve()}},document:{createElement:(tag)=>tag==='canvas'?canvas():{style:{},click(){calls.downloads++},remove(){}},body:{append(){}}},fetch:async()=>({ok:true,blob:async()=>({type:'image/png',size:100})}),File:FileMock,URL:{createObjectURL:()=> 'blob:card',revokeObjectURL(){}},setTimeout:()=>{},Map,Promise,TextEncoder,console};vm.runInNewContext(source,context);const api=context.window.KindeloraKindnessCard;
(async()=>{assert.match(html,/special-moments-kindness-card\.js/);assert.match(ui,/Preview selected card/);assert.match(ui,/Share a kind thought/);assert.match(ui,/cardPicker\.value/);assert.match(source,/file_000000006a9c820e97e73deecb044c16\.png/);assert.match(source,/file_00000000f0e4820e8f4eda3d9338ece2\.png/);for(const choice of ['signature','strength','gratitude']){await api.prepare(choice);const result=await api.share(choice);assert.equal(result,'shared');const last=calls.share.at(-1);assert.equal(last.files.length,1);assert.equal(last.files[0].type,'image/png');assert.match(last.text,/kindelora\.pages\.dev/)}assert.equal(calls.downloads,0);context.navigator.canShare=()=>false;assert.equal(await api.share('strength'),'downloaded');assert.equal(calls.downloads,1);context.navigator.canShare=()=>true;context.navigator.share=()=>Promise.reject(Object.assign(new Error('cancel'),{name:'AbortError'}));assert.equal(await api.share('signature'),'cancelled');assert.equal(calls.downloads,1);assert.match(await api.preview('gratitude'),/^blob:/);context.FileReader=class{readAsDataURL(){this.result='data:image/png;base64,AA==';this.onload()}};assert.match(await api.preview('signature'),/^data:image\/png;base64,/);console.log('Special Moments share regression passed');})().catch(e=>{console.error(e);process.exitCode=1});
// The member dashboard must accurately describe implemented sharing, without promising notifications.
const profile=fs.readFileSync('my-kindelora.html','utf8');
assert.match(profile,/href="\/special-moments\.html">Explore kindness cards/);
assert.match(profile,/Download recurring calendar invitations/);
assert.match(profile,/Automatic KINDELORA reminders are not yet available/);
assert.doesNotMatch(profile,/premium cards are not yet available|cards are being prepared|being introduced in stages/i);
assert.match(html,/February 29 recurrences normally occur only in leap years/);
assert.match(html,/Choose alerts in your calendar app/);
assert.match(fs.readFileSync('tests/special-moments-production-smoke.sh','utf8'),/special-moments\.js\?v=16/);
console.log('PASS: dashboard and Special Moments readiness copy and smoke version aligned');

const calendarSource=fs.readFileSync('special-moments-calendar.js','utf8');
class FixedDate extends Date { constructor(...args){super(...(args.length?args:['2026-12-07T12:00:00Z']))} }
let calendarBlob;const calendarCalls=[];
const calendarContext={window:{},Date:FixedDate,crypto:{randomUUID:()=> '12345678-1234-1234-1234-123456789abc'},TextEncoder,Blob,File:class extends Blob{constructor(parts,name,options){super(parts,options);this.name=name}},URL:{createObjectURL(blob){calendarBlob=blob;return 'blob:calendar'},revokeObjectURL(){}},document:{createElement:()=>({click(){},remove(){}}),body:{append(){}}},navigator:{canShare:()=>true,share:async p=>{calendarCalls.push(p)}},setTimeout(){}};
vm.runInNewContext(calendarSource,calendarContext);
const calendar=calendarContext.window.KindeloraCalendar;
(async()=>{
 calendar.download({month:12,day:7,label:'Today'});
 let ics=await calendarBlob.text();assert.match(ics,/DTSTART;VALUE=DATE:20261207\r\n/);assert.match(ics,/DTEND;VALUE=DATE:20261208\r\n/);assert.doesNotMatch(ics,/BEGIN:VALARM/);
 calendar.download({month:2,day:29,label:'Leap day'},7);
 ics=await calendarBlob.text();assert.match(ics,/DTSTART;VALUE=DATE:20280229/);assert.match(ics,/DTEND;VALUE=DATE:20280301/);assert.match(ics,/RRULE:FREQ=YEARLY/);assert.match(ics,/TRIGGER:-P7D/);assert.match(ics,/ACTION:DISPLAY/);
 calendar.download({month:1,day:1,label:'New year'},14);
 ics=await calendarBlob.text();assert.match(ics,/DTSTART;VALUE=DATE:20270101/);assert.match(ics,/TRIGGER:-P14D/);
 assert.throws(()=>calendar.download({month:4,day:31,label:'Invalid'}));
 assert.throws(()=>calendar.download({month:1,day:1,label:'Invalid reminder'},3));
 assert.equal(await calendar.share({month:12,day:31,label:'A, B; C\r\nATTENDEE:bad'},1),'file');
 const shared=await calendarCalls[0].files[0].text();
 assert.match(shared,/DTEND;VALUE=DATE:20270101/);assert.match(shared,/TRIGGER:-P1D/);
 assert.doesNotMatch(shared,/\r\nATTENDEE:/);
 calendarContext.navigator.canShare=()=>false;
 assert.equal(await calendar.share({month:1,day:1,label:'Private'}),'unsupported');
 console.log('PASS: next local-date occurrence, leap day, recurrence, opt-in reminders and private file share');
})().catch(e=>{console.error(e);process.exitCode=1});

 // Run the real page controller with an isolated DOM, fake member and saved occasion.
 (async()=>{
 const nodes={};let requests=0,memberStatus=200,momentsStatus=200,hold=null;
 class Element {
  constructor(){this.value='';this.hidden=false;this.disabled=false;this.children=[];this.handlers={};this.dataset={};this.style={};this.classList={add(){}};this.textContent='';}
  addEventListener(event,fn){this.handlers[event]=fn;}
  emit(event,arg={}){return this.handlers[event]?.(arg);}
  add(option){this.children.push(option);}
  append(...items){this.children.push(...items);}
  replaceChildren(){this.children=[];}
  setAttribute(){}
  removeAttribute(){}
  focus(){}
  scrollIntoView(){}
  reset(){for(const id of ['occasion-label','occasion-month','occasion-day'])nodes[id].value='';nodes['occasion-type'].value='birthday';}
 }
 for(const id of ['session-state','private-content','moments-list','list-status','form-status','occasion-month','occasion-day','add-moment','occasion-label','occasion-type','moment-form'])nodes[id]=new Element();
 const doc=new Element();doc.getElementById=id=>nodes[id];doc.createElement=()=>new Element();
 const win=new Element(),nav={onLine:true};const response=(status,data)=>({status,json:async()=>data});
 const saved={moments:[{id:'fixture',label:'Private birthday',occasion_type:'birthday',month:5,day:10}]};
 const fetch=async(path,options)=>{requests++;assert.equal(options.cache,'no-store');if(path==='/api/member/me')return response(memberStatus,{authenticated:memberStatus===200});assert.equal(path,'/api/member/moments');if(hold)return hold;return response(momentsStatus,saved);};
 const settle=async()=>{for(let i=0;i<8;i++)await new Promise(resolve=>setImmediate(resolve));};
 vm.runInNewContext(ui,{window:win,document:doc,navigator:nav,location:{replace(){}},fetch,Option:class{constructor(text,value){this.text=text;this.value=value}},URL:{revokeObjectURL(){}},Date,confirm:()=>true});
 await settle();
 assert.equal(nodes['private-content'].hidden,false);assert.equal(nodes['moments-list'].children.length,1);
 nodes['occasion-label'].value='Unsaved private label';
 doc.hidden=true;doc.emit('visibilitychange');
 assert.equal(nodes['private-content'].hidden,true);assert.equal(nodes['moments-list'].children.length,0);assert.equal(nodes['occasion-label'].value,'');
 momentsStatus=401;doc.hidden=false;doc.emit('visibilitychange');await settle();
 assert.equal(nodes['private-content'].hidden,true);assert.equal(nodes['add-moment'].disabled,true);assert.match(nodes['session-state'].textContent,/session has ended/);
 momentsStatus=200;win.emit('online');await settle();assert.equal(nodes['moments-list'].children.length,1);
 // A delayed response must not restore private data after page suspension.
 let resolveHeld;hold=new Promise(resolve=>{resolveHeld=resolve});
 doc.hidden=true;doc.emit('visibilitychange');doc.hidden=false;doc.emit('visibilitychange');await settle();
 doc.hidden=true;doc.emit('visibilitychange');resolveHeld(response(200,saved));hold=null;await settle();
 assert.equal(nodes['private-content'].hidden,true);assert.equal(nodes['moments-list'].children.length,0);
 doc.hidden=false;doc.emit('visibilitychange');await settle();assert.equal(nodes['private-content'].hidden,false);
 nav.onLine=false;win.emit('offline');assert.equal(nodes['private-content'].hidden,true);assert.equal(nodes['moments-list'].children.length,0);
 const before=requests;await nodes['moment-form'].emit('submit',{preventDefault(){}});assert.equal(requests,before);
 console.log('PASS: actual Special Moments controller hides private dates, clears unsaved changes, revalidates session and rejects stale responses and offline saves');
 })().catch(e=>{console.error(e);process.exitCode=1});

 // Profile uses the same privacy-first session lifecycle; exercise the real controller.
 (async()=>{
 const nodes={};class El{constructor(){this.value='';this.textContent='';this.hidden=false;this.disabled=false;this.dataset={};this.handlers={}}addEventListener(n,f){this.handlers[n]=f}emit(n,e={}){return this.handlers[n]?.(e)}}
 for(const id of ['session-status','profile-content','preferred-name','save-name','name-status','name-form'])nodes[id]=new El();
 const doc=new El(),win=new El(),nav={onLine:true};doc.getElementById=id=>nodes[id];let prefStatus=200,hold=null,requests=0;
 const response=(status,data)=>({status,json:async()=>data});
 const fetch=async(url,opts)=>{requests++;assert.equal(opts.cache,'no-store');if(url==='/api/member/me')return response(200,{authenticated:true});assert.equal(url,'/api/member/preferences');if(hold)return hold;return response(prefStatus,{preferred_name:'Private name'});};
 const settle=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r));};
 vm.runInNewContext(fs.readFileSync('my-kindelora.js','utf8'),{document:doc,window:win,navigator:nav,location:{replace(){}},fetch});
 await settle();assert.equal(nodes['profile-content'].hidden,false);assert.equal(nodes['preferred-name'].value,'Private name');
 doc.hidden=true;doc.emit('visibilitychange');assert.equal(nodes['preferred-name'].value,'');assert.equal(nodes['profile-content'].hidden,true);
 prefStatus=401;doc.hidden=false;doc.emit('visibilitychange');await settle();assert.equal(nodes['profile-content'].hidden,true);assert.equal(nodes['save-name'].disabled,true);
 prefStatus=200;win.emit('online');await settle();assert.equal(nodes['preferred-name'].value,'Private name');
 let resolve;hold=new Promise(r=>resolve=r);nodes['preferred-name'].value='Updated';const saving=nodes['name-form'].emit('submit',{preventDefault(){}});
 doc.hidden=true;doc.emit('visibilitychange');resolve(response(200,{preferred_name:'Updated'}));hold=null;await saving;assert.equal(nodes['preferred-name'].value,'');assert.equal(nodes['profile-content'].hidden,true);
 doc.hidden=false;doc.emit('visibilitychange');await settle();assert.equal(nodes['preferred-name'].value,'Private name');
 nav.onLine=false;win.emit('offline');const before=requests;await nodes['name-form'].emit('submit',{preventDefault(){}});assert.equal(requests,before);
 assert.match(profile,/my-kindelora\.js\?v=4/);
 console.log('PASS: actual profile controller hides private name, revalidates session, suppresses stale save results and prevents offline edits');
 })().catch(e=>{console.error(e);process.exitCode=1});
