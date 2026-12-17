import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {localMoment,chooseMoment} from '../assets/js/signature-moment.mjs';
import {categoryOf} from './catalogue-policy.mjs';
const released=[{id:'sleep-01',title:'Rest',duration:60},{id:'daily-calm-01',title:'Calm',duration:60},{id:'breathe-01',title:'Breathe',duration:60},{id:'reset-01',title:'Reset',duration:60},{id:'sleep-02',title:'Rest again',duration:120}];
test('time of day uses device-local hour boundaries and safe fallback',()=>{
 for(const [hour,category] of [[0,'sleep'],[4,'sleep'],[5,'breathe'],[11,'breathe'],[12,'reset'],[16,'reset'],[17,'sleep'],[23,'sleep'],[-1,'sleep'],[NaN,'sleep']])assert.equal(localMoment(hour).category,category);
});
test('recommendation uses only released sessions, rotates and never mutates input',()=>{
 const snapshot=JSON.stringify(released);
 assert.equal(chooseMoment(released,8,1,categoryOf).id,'breathe-01');
 assert.equal(chooseMoment(released,14,1,categoryOf).id,'reset-01');
 assert.equal(chooseMoment(released,20,1,categoryOf).id,'sleep-02');
 assert.equal(chooseMoment(released,20,2,categoryOf).id,'sleep-01');
 assert.equal(JSON.stringify(released),snapshot);
});
test('missing categories fall back only to released daily calm or other released session',()=>{
 assert.equal(chooseMoment(released.slice(0,2),8,0,categoryOf).id,'daily-calm-01');
 assert.equal(chooseMoment(released.slice(0,1),8,-1,categoryOf).id,'sleep-01');
 assert.equal(chooseMoment([],8,1,categoryOf),null);
});
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('public daily welcome never uses storage, identity, network or audio',()=>{
 const home=read('assets/js/home-signature.mjs'),helper=read('assets/js/signature-moment.mjs');
 assert.doesNotMatch(home+helper,/\b(fetch|localStorage|sessionStorage|document\.cookie|Audio)\b/);
 assert.match(home,/new Date\(\)\.getHours\(\)/);
 assert.match(read('experience-centre-preview.html'),/id="wb-local-moment"[^>]*hidden/);
});
test('member recommendations remain gated by verified access and released catalogue',()=>{
 const src=read('wellbeing/member-hub.mjs');
 assert.match(src,/gate\.available!==true\|\|gate\.entitled!==true/);
 assert.match(src,/catalogue=validated;[\s\S]*?draw\(\);showFeature\(\)/);
 assert.match(src,/chooseMoment\(catalogue,now\.getHours\(\),day,categoryOf\)/);
 assert.match(src,/response\.status===401[^}]*showAccessAction\('signin'\)/);
 assert.match(src,/response\.status===403[^}]*showAccessAction\('plus'\)/);
 assert.match(src,/function clear\(\)\{if\(quickNav\)quickNav.hidden=true;if\(quickSleep\)quickSleep.hidden=true;showAccessAction\(null\);resetPersonal\(\);clearJourneyPlan\(\);clearSleep\(\)/);
});
test('member name is only displayed after entitlement and preference validation',()=>{
 const src=read('wellbeing/sanctuary-greeting.mjs');
 assert.match(src,/access\.available!==true\|\|access\.entitled!==true/);
 assert.match(src,/name\.length>0&&name\.length<=40/);
 assert.match(src,/localMoment\(new Date\(\)\.getHours\(\)\)\.greeting/);
 assert.match(src,/addEventListener\('pagehide',clear\)/);
});
test('app shortcut reaches public quiet moment and preserves original app identity',()=>{
 const m=JSON.parse(read('manifest.webmanifest'));
 assert.equal(m.id,'/');assert.equal(m.start_url,'/');
 assert.ok(m.shortcuts.some(x=>x.url==='/#wb-free-moment'));
 assert.match(read('experience-centre-preview.html'),/id="wb-free-moment"/);
 const root=read('index.html');assert.match(root,/src="\/assets\/js\/cx-legacy-route\.js"/);assert.match(root,/href="\/experience-centre-preview\.html#wb-free-moment"/);
 let redirect=null;vm.runInNewContext(read('assets/js/cx-legacy-route.js'),{location:{hash:'#wb-free-moment',replace:v=>{redirect=v}},document:{getElementById:()=>null},window:{addEventListener:()=>{}}});assert.equal(redirect,'/experience-centre-preview.html#wb-free-moment');
});
