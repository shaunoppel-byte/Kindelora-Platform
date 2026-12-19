import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const html=readFileSync('member-farewell.html','utf8');
const js=readFileSync('member-farewell.js','utf8');
const welcome=readFileSync('member-welcome.js','utf8');
const farewellCSS=readFileSync('approved-farewell.css','utf8');
// Keep the accessible, personalised farewell copy over the founder-approved artwork.
assert.ok(html.includes('class="farewell-card"'),'Farewell card must be present');
assert.ok(html.includes('/approved-farewell.css?v=20261219-premium'),'Load the responsive approved farewell design');
assert.ok(farewellCSS.includes('/assets/Cherry%20Blossom%20Mountain%20Sunrise-2.png'),'Use the founder-approved farewell artwork');
assert.ok(farewellCSS.includes("url('/assets/Cherry%20Blossom%20Mountain%20Sunrise-2.png')"),'Use the exact original farewell artwork on desktop');
assert.ok(html.includes('<div class="farewell-artwork" aria-hidden="true">'),'Keep the mobile artwork decorative');
assert.ok(farewellCSS.includes('aspect-ratio:4/3;max-height:52svh'),'Keep enlarged mobile farewell artwork visible and responsive');
assert.ok(html.includes('id="farewell-title"'),'Farewell heading must be accessible');
assert.ok(html.includes('Until next time'),'Farewell copy must remain warm and human');
assert.ok(html.includes('There is always a place for you here'),'Retain never-alone promise');
assert.ok(html.includes('href="/plus-account.html#login"'),'Provide a way to sign in again');
assert.ok(html.includes('href="/"'),'Provide a way home');
assert.ok(!html.includes('Goodbye, Shaun'),'Do not hardcode a member identity');
assert.ok(!js.includes('email.split'),'Do not infer a name from email');
assert.ok(js.includes('name.textContent'),'Dynamic member names must use textContent');
assert.ok(html.includes('id="signout-state"')&&html.includes('id="retry"'),'Keep signout feedback and retry');
assert.ok(js.includes("fetch('/api/member/logout'"),'Farewell must revoke session');
assert.ok(js.includes("verify.status!==401"),'Farewell must verify signed-out state');
assert.ok(js.includes("retry.addEventListener('click',finish)"),'Failure must offer retry');
assert.ok(welcome.includes("location.assign('/member-farewell.html')"),'Signout button must navigate to farewell');
console.log('PASS: accessible farewell card, privacy-safe naming, session-revocation path, retry');


// Regression: the previously approved mobile artwork was a fixed-name poster,
// even though the real authenticated name was being set in the DOM.
const welcomeHTML=readFileSync('member-welcome.html','utf8');
const welcomeCSS=readFileSync('approved-welcome.css','utf8');
assert.ok(welcomeHTML.includes('id="welcome-greeting"')&&welcomeHTML.includes('id="member-name"'));
assert.ok(welcomeHTML.includes('/approved-welcome.css?v=20261219-mobile-polish-r4'),'Load the current cache-busted approved welcome stylesheet');
assert.ok(welcomeHTML.includes('/member-welcome.js?v=6'));
assert.ok(html.includes('/member-farewell.js?v=2'));
assert.ok(!welcomeCSS.includes('file_000000006170820e8fbfcee5327aa110.png'),'Do not use the baked-name poster');
assert.ok(welcomeCSS.includes('Golden%20Halo%20Over%20Misty%20Blossom%20Mountains-1.png'),'Reuse text-free approved image');
assert.ok(welcomeCSS.includes("background:#32183c url('/assets/Golden%20Halo%20Over%20Misty%20Blossom%20Mountains-1.png') center/cover no-repeat"),'Show the approved welcome image without an overlay on mobile');
assert.ok(welcomeCSS.includes("url('/assets/Golden%20Halo%20Over%20Misty%20Blossom%20Mountains-1.png') center/cover no-repeat"),'Use the approved image as the cinematic desktop background');
assert.ok(!welcomeCSS.includes('font-size:1px'),'Do not hide live names/actions');
const duplicateSelector=".member-shell:has(#kc-plus-identity[data-verified-reason=\"active\"]:not([hidden])) .welcome-stage>.member-state[data-confirmed-paid=\"true\"]";
const duplicateRule=welcomeCSS.split('\n').find(line=>line.startsWith(duplicateSelector+'{'));
assert.ok(duplicateRule&&duplicateRule.includes('clip-path:inset(50%)'));
assert.doesNotMatch(welcomeCSS.replace(duplicateRule,''),/clip-path:\s*(?!none)/,'Do not clip live names/actions');
assert.match(welcomeCSS,/welcome-content\[hidden\]\{display:none!important\}/);
assert.ok(!welcome.includes('localStorage')&&!welcome.includes('sessionStorage')&&!welcome.includes('email.split'),'No client-stored or inferred names');
assert.ok(welcomeHTML.includes('id="plus-member-benefits"'),'Preserve the existing PLUS membership benefits');
assert.ok(welcomeHTML.includes('/assets/js/verified-plus-identity.js'),'Preserve verified PLUS identity banner');

import {runInNewContext} from 'node:vm';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function response(status,data={}){
 return {status,ok:status>=200&&status<300,json:async()=>data};
}
function environment(ids,fetch){
 const nodes=new Map(ids.map(id=>[id,{textContent:'',hidden:false,disabled:false,dataset:{},
  handlers:new Map(),addEventListener(event,fn){this.handlers.set(event,fn)}}]));
 const win=new Map(),doc=new Map(),location={replace:()=>{},assign:()=>{}};
 const document={hidden:false,getElementById:id=>nodes.get(id),addEventListener:(event,fn)=>doc.set(event,fn)};
 const navigator={onLine:true};
 const window={addEventListener:(event,fn)=>win.set(event,fn)};
 return {nodes,win,doc,document,navigator,context:{window,document,navigator,location,fetch}};
}
const welcomeIDs=['loading','welcome-content','member-name','welcome-greeting','membership-state','signout'];
let profile='Lisa',prefStatus=200,auth=true,entitled=false,paid=false,delayPrefs=null;
const w=environment(welcomeIDs,async url=>{
 if(url==='/api/member/me')return response(auth?200:401,{authenticated:auth,member:{id:'fixture-member'}});
 if(url==='/api/member/preferences')return delayPrefs?await delayPrefs:response(prefStatus,{preferred_name:profile});
 if(url==='/api/member/entitlement')return response(200,{authenticated:true,plus:entitled,reason:entitled?(paid?'active':'complimentary_trial'):'free'});
 throw Error('Unexpected welcome fetch: '+url);
});
runInNewContext(welcome,w.context);
await flush();
assert.equal(w.nodes.get('welcome-greeting').textContent,'Welcome back,');
assert.equal(w.nodes.get('member-name').textContent,'Lisa');
assert.equal(w.nodes.get('welcome-content').hidden,false);
w.document.hidden=true;w.doc.get('visibilitychange')();
assert.equal(w.nodes.get('member-name').textContent,'KINDELORA');
assert.equal(w.nodes.get('welcome-content').hidden,true);
profile='Michael';entitled=true;w.document.hidden=false;w.doc.get('visibilitychange')();await flush();
assert.equal(w.nodes.get('member-name').textContent,'Michael');
assert.match(w.nodes.get('membership-state').textContent,/complimentary PLUS trial is active/);
assert.equal(w.nodes.get('membership-state').dataset.confirmedPaid,undefined);
w.document.hidden=true;w.doc.get('visibilitychange')();paid=true;w.document.hidden=false;w.doc.get('visibilitychange')();await flush();
assert.equal(w.nodes.get('membership-state').dataset.confirmedPaid,'true');
w.document.hidden=true;w.doc.get('visibilitychange')();assert.equal(w.nodes.get('membership-state').dataset.confirmedPaid,undefined);paid=false;
w.document.hidden=true;w.doc.get('visibilitychange')();profile=null;w.document.hidden=false;w.doc.get('visibilitychange')();await flush();
assert.equal(w.nodes.get('welcome-greeting').textContent,'Welcome to');
assert.equal(w.nodes.get('member-name').textContent,'KINDELORA');
w.document.hidden=true;w.doc.get('visibilitychange')();profile='x'.repeat(41);w.document.hidden=false;w.doc.get('visibilitychange')();await flush();
assert.equal(w.nodes.get('member-name').textContent,'KINDELORA');
w.document.hidden=true;w.doc.get('visibilitychange')();prefStatus=503;w.document.hidden=false;w.doc.get('visibilitychange')();await flush();
assert.equal(w.nodes.get('member-name').textContent,'KINDELORA');
w.document.hidden=true;w.doc.get('visibilitychange')();prefStatus=200;
let resolvePrefs;delayPrefs=new Promise(r=>{resolvePrefs=r});
w.document.hidden=false;w.doc.get('visibilitychange')();await flush();
w.document.hidden=true;w.doc.get('visibilitychange')();resolvePrefs(response(200,{preferred_name:'Stale name'}));await flush();
assert.equal(w.nodes.get('welcome-content').hidden,true);
assert.equal(w.nodes.get('member-name').textContent,'KINDELORA');
delayPrefs=null;auth=false;w.document.hidden=false;w.doc.get('visibilitychange')();await flush();
assert.equal(w.nodes.get('welcome-content').hidden,true);
console.log('PASS: welcome verified-name, different account, unnamed, long, unavailable, stale/hidden and signed-out states, preserved trial status');

async function farewellFixture({preferred='Lisa',fail=false,already=false,hold=false}={}){
 let signedOut=already,release,postCount=0;
 const pending=new Promise(r=>{release=r});
 const f=environment(['farewell-name','signout-state','retry'],async (url,opts)=>{
  if(url==='/api/member/me')return response(signedOut?401:200,{authenticated:!signedOut});
  if(url==='/api/member/preferences')return response(200,{preferred_name:preferred});
  if(url==='/api/member/logout'){assert.equal(opts.method,'POST');postCount++;if(hold)await pending;
   if(fail)return response(503);signedOut=true;return response(200);}
  throw Error('Unexpected farewell fetch: '+url);
 });
 runInNewContext(js,f.context);
 await flush();
 return {f,release,setFail:v=>{fail=v;},setSignedOut:v=>{signedOut=v;},setPreferred:v=>{preferred=v;},postCount:()=>postCount};
}
let a=await farewellFixture();
assert.equal(a.f.nodes.get('farewell-name').textContent,', Lisa');
assert.match(a.f.nodes.get('signout-state').textContent,/signed out securely/);
assert.equal(a.postCount(),1);
a.f.win.get('pagehide')();a.f.win.get('pageshow')({persisted:true});
assert.equal(a.f.nodes.get('farewell-name').textContent,'');
a=await farewellFixture({preferred:null});
assert.equal(a.f.nodes.get('farewell-name').textContent,'');
assert.equal(a.postCount(),1);
a=await farewellFixture({already:true});
assert.equal(a.f.nodes.get('farewell-name').textContent,'');
assert.equal(a.postCount(),0);
a=await farewellFixture({fail:true,preferred:'Old name'});
assert.equal(a.f.nodes.get('farewell-name').textContent,'');
assert.equal(a.f.nodes.get('retry').hidden,false);
a.setFail(false);a.setPreferred('New name');a.f.nodes.get('retry').handlers.get('click')();await flush();
assert.equal(a.f.nodes.get('farewell-name').textContent,', New name');
assert.equal(a.postCount(),2);
a=await farewellFixture({hold:true,preferred:'Hidden name'});
assert.equal(a.f.nodes.get('farewell-name').textContent,'');
a.f.document.hidden=true;a.f.doc.get('visibilitychange')();a.release();await flush();
assert.equal(a.f.nodes.get('farewell-name').textContent,'');
assert.match(a.f.nodes.get('signout-state').textContent,/signed out securely/);
console.log('PASS: farewell verified profile, unnamed/already signed out, error/retry identity, page lifecycle and hidden in-flight logout');

assert.ok(welcomeHTML.includes('href="/wellbeing/reflect.html">My REFLECT Space</a>'));
assert.ok(welcomeHTML.includes('id="member-complimentary-pass"'));
assert.ok(welcomeCSS.includes('.member-shell:has(#kc-plus-identity[data-verified-reason="active"]:not([hidden])) #member-complimentary-pass{display:none!important}'));

assert.ok(readFileSync("functions/api/member/entitlement.js","utf8").includes('verified.reason==="active"?{reason:"active"}'),"Paid entitlement must expose the verified active reason");
