import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const page=read('join-kindelora.html'),js=read('join-kindelora.js');
for(const link of ['/plus-account.html#register','/plus-account.html#login','/plus-checkout.html?plan=monthly','/plus-checkout.html?plan=annual','/payment-information.html'])assert.ok(page.includes('href="'+link+'"'),link);
assert.ok(page.includes('id="trial-link" href="/trial-checkout.html" hidden'));
assert.ok(page.includes('No subscription or payment is started by creating an account.'));
assert.ok(read('welcome.html').includes('href="/join-kindelora.html"'));
assert.doesNotMatch(page,/<form\b|<input\b/);
assert.doesNotMatch(js,/localStorage|sessionStorage|document\.cookie|method\s*:\s*['"]POST/);
async function run(trial,fail=false){
 const ids=['registration-readiness','checkout-readiness','trial-notice','trial-message','trial-link'];
 const nodes=Object.fromEntries(ids.map(id=>[id,{textContent:'',hidden:true}]));
 const calls=[];
 const data={'/api/member/registration-config':{available:true},'/api/plus/status':{checkoutAvailable:true},'/api/member/trial-live-checkout':trial};
 vm.runInNewContext(js,{document:{getElementById:id=>nodes[id]},AbortSignal,fetch:async(path,opts)=>{calls.push(path);assert.equal(opts.cache,'no-store');assert.equal(opts.credentials,'same-origin');assert.ok(!opts.method);if(fail)throw Error('offline');return {ok:true,json:async()=>data[path]};}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.length,3);assert.equal(nodes['trial-notice'].hidden,false);
 return nodes;
}
let n=await run({ok:true,trialAvailable:false,immediateOptionUnchanged:true});
assert.ok(n['registration-readiness'].textContent.includes('registration is open'));
assert.ok(n['trial-message'].textContent.includes('not currently available'));
assert.equal(n['trial-link'].hidden,true);
n=await run({ok:true,trialAvailable:true,immediateOptionUnchanged:false});assert.equal(n['trial-link'].hidden,true);
n=await run({ok:true,trialAvailable:true,immediateOptionUnchanged:true});assert.equal(n['trial-link'].hidden,false);
n=await run({},true);assert.equal(n['trial-link'].hidden,true);assert.ok(n['trial-message'].textContent.includes('could not be verified'));
console.log('PASS: direct account and existing checkout links; read-only availability; free trial fail-closed; no credential storage or payment writes');

// Public crawler metadata only. Never promise the unavailable trial in link previews.
assert.ok(page.includes('rel="canonical" href="https://kindelora.pages.dev/join-kindelora"'));
assert.ok(page.includes('property="og:url" content="https://kindelora.pages.dev/join-kindelora"'));
for(const key of ['og:title','og:description','og:image','og:image:alt','og:site_name'])assert.equal((page.match(new RegExp('property="'+key+'"','g'))||[]).length,1,key);
const image=page.match(/property="og:image" content="([^"]+)"/)[1];
assert.equal(new URL(image).origin,'https://kindelora.pages.dev');
assert.ok(fs.existsSync(new URL('../'+decodeURIComponent(new URL(image).pathname.slice(1)),import.meta.url)),'Existing social artwork missing');
assert.ok(page.includes('name="twitter:card" content="summary_large_image"'));
assert.doesNotMatch(page.match(/property="og:description" content="([^"]+)"/)[1],/seven.day|7.day|free trial/i);
console.log('PASS: canonical social metadata and existing artwork; no unavailable trial claims');

 // Specific, verified production benefits and exact annual price arithmetic.
 assert.match(page,/14 released recordings across BREATHE, SLEEP, RESET, MEDITATE, SOUNDSCAPES and DAILY CALM/);
 assert.match(page,/7 December reflection and listen to its SEREN narration/);
 assert.match(page,/Equivalent to \$7\.50 USD per month, billed annually at \$89\.99 USD/);
 assert.equal((89.99/12).toFixed(2),'7.50');
 assert.equal(Math.round((1-89.99/(8.99*12))*100),17);
 assert.match(page,/Already a member\? <a href="\/plus-account\.html#login">/);
 assert.match(page,/PLUS access is subject to verified payment and released content/);
 console.log('PASS: verified release benefits, exact annual billing disclosure and existing-member sign-in');

const helpPage=read('payment-information.html');
assert.match(page,/href="\/payment-information\.html#membership-help"/);
assert.match(helpPage,/id="membership-help"/);
for(const link of ['/plus-account.html#register','/plus-account.html#login','/join-kindelora#plans','/member-payments.html','/terms.html','mailto:oppelenterprises@gmail.com'])assert.ok(helpPage.includes('href="'+link+'"'),link);
assert.match(helpPage,/contact support rather than submitting another payment/);
assert.match(helpPage,/Never email your card number, security code, password or verification code/);
assert.match(helpPage,/this page does not initiate a payment or a trial/);
assert.match(helpPage,/Your statutory rights remain unaffected/);
assert.match(helpPage,/Merchant-review disclosure/);
assert.doesNotMatch(helpPage,/<form\b|<input\b/);
console.log('PASS: customer billing help, no duplicate-payment instruction, no credential collection, existing merchant safeguards retained');

 // Current customer privacy disclosures must not describe a registration-disabled preview.
 const privacy=read('privacy.html');
 assert.doesNotMatch(privacy,/Paid memberships, checkout, account registration and recurring notifications are not active|Free preview — information/);
 assert.match(privacy,/Free account registration is available/);
 assert.match(privacy,/Clearing browser storage does not delete information stored in your member account/);
 assert.match(privacy,/Special Moments uses an occasion type, label, month and day/);
 assert.match(privacy,/creating a free account does not initiate a payment/);
 assert.match(privacy,/seven-day trial is not currently available/);
 assert.match(privacy,/mailto:oppelenterprises@gmail.com/);
 assert.match(privacy,/not establish a final retention schedule or replace a formally reviewed privacy notice/);
 for(const link of ['/my-kindelora.html','/special-moments.html','/payment-information.html','/terms.html','/legal-company.html','/contact.html'])assert.ok(privacy.includes('href="'+link+'"'),link);
 console.log('PASS: current account and member storage disclosure, customer support and payment privacy; legal review qualification retained');

 // Actual read-only payment-history controller, synthetic receipts only.
 {
 class El{constructor(){this.hidden=false;this.disabled=false;this.textContent='';this.children=[];this.handlers={}}addEventListener(e,f){this.handlers[e]=f}emit(e,arg={}){return this.handlers[e]?.(arg)}append(...els){this.children.push(...els)}replaceChildren(...els){this.children=els}}
 const nodes=Object.fromEntries(['payment-status','payment-rows','payment-table','payment-login','payment-refresh'].map(id=>[id,new El()]));
 const doc=new El(),win=new El(),nav={onLine:true};doc.getElementById=id=>nodes[id];doc.createElement=()=>new El();
 let mode=200,hold=null;
 const receipt={plan:'monthly',kind:'initial',reference:'fixture-only',verified_at:'2026-12-07T08:00:00Z',amount_minor:12345};
 const response=(status,data)=>({status,ok:status===200,json:async()=>data}),payload={ok:true,currency:'ZAR',receipts:[receipt]};
 const fetch=async(url,o)=>{assert.equal(url,'/api/member/payment-history');assert.equal(o.cache,'no-store');assert.equal(o.method,undefined);return hold||response(mode,mode===200?payload:{})};
 const settle=()=>new Promise(r=>setImmediate(r));
 vm.runInNewContext(read('member-payments.js'),{document:doc,window:win,navigator:nav,fetch});
 await settle();assert.equal(nodes['payment-table'].hidden,false);assert.equal(nodes['payment-rows'].children[0].children[4].textContent,'fixture-only');
 doc.hidden=true;doc.emit('visibilitychange');assert.equal(nodes['payment-rows'].children.length,0);assert.equal(nodes['payment-table'].hidden,true);
 mode=401;doc.hidden=false;doc.emit('visibilitychange');await settle();assert.equal(nodes['payment-login'].hidden,false);assert.equal(nodes['payment-table'].hidden,true);
 mode=200;win.emit('online');await settle();assert.equal(nodes['payment-rows'].children.length,1);
 let resolve;hold=new Promise(r=>resolve=r);nodes['payment-refresh'].emit('click');await settle();
 nav.onLine=false;win.emit('offline');resolve(response(200,payload));hold=null;await settle();assert.equal(nodes['payment-rows'].children.length,0);assert.equal(nodes['payment-refresh'].disabled,true);
 nav.onLine=true;win.emit('online');await settle();assert.equal(nodes['payment-table'].hidden,false);
 payload.receipts.push({...receipt,kind:'unexpected'});await nodes['payment-refresh'].emit('click');assert.equal(nodes['payment-rows'].children.length,0);assert.equal(nodes['payment-table'].hidden,true);assert.equal(nodes['payment-refresh'].disabled,false);
 assert.match(read('member-payments.html'),/member-payments\.js\?v=2/);
 console.log('PASS: read-only payment history privacy lifecycle, stale response protection, invalid receipt rejection and retry');
 }

 // Welcome screen: exact controller, synthetic session and entitlement responses.
 {
 class El{constructor(){this.hidden=false;this.disabled=false;this.textContent='';this.handlers={}}addEventListener(e,f){this.handlers[e]=f}emit(e,arg={}){return this.handlers[e]?.(arg)}}
 const nodes=Object.fromEntries(['loading','welcome-content','member-name','membership-state','signout'].map(id=>[id,new El()]));
 const doc=new El(),win=new El(),nav={onLine:true};doc.getElementById=id=>nodes[id];let me=200,ent=200,plus=true,hold=null,redirect='';
 const response=(status,data)=>({status,json:async()=>data});
 const fetch=async(url,o)=>{assert.equal(o.cache,'no-store');assert.equal(o.method,undefined);if(url==='/api/member/me')return response(me,{authenticated:me===200});if(url==='/api/member/preferences')return response(200,{preferred_name:'Private fixture'});assert.equal(url,'/api/member/entitlement');return hold||response(ent,{authenticated:true,plus});};
 const settle=()=>new Promise(r=>setImmediate(r));
 vm.runInNewContext(read('member-welcome.js'),{document:doc,window:win,navigator:nav,location:{replace(p){redirect=p},assign(p){redirect=p}},fetch});
 await settle();assert.equal(nodes['member-name'].textContent,'Private fixture');assert.match(nodes['membership-state'].textContent,/PLUS membership is active/);
 doc.hidden=true;doc.emit('visibilitychange');assert.equal(nodes['member-name'].textContent,'friend');assert.equal(nodes['welcome-content'].hidden,true);assert.equal(nodes['membership-state'].textContent,'');
 ent=503;doc.hidden=false;doc.emit('visibilitychange');await settle();assert.match(nodes['membership-state'].textContent,/could not be confirmed/);assert.doesNotMatch(nodes['membership-state'].textContent,/free space/);
 ent=200;plus=false;win.emit('online');await settle();assert.match(nodes['membership-state'].textContent,/free space/);
 let resolve;hold=new Promise(r=>resolve=r);win.emit('online');await settle();nav.onLine=false;win.emit('offline');resolve(response(200,{authenticated:true,plus:true}));hold=null;await settle();assert.equal(nodes['welcome-content'].hidden,true);assert.equal(nodes['member-name'].textContent,'friend');assert.equal(nodes['membership-state'].textContent,'');
 nav.onLine=true;win.emit('online');await settle();nodes.signout.emit('click');assert.equal(redirect,'/member-farewell.html');assert.equal(nodes['member-name'].textContent,'friend');assert.equal(nodes['welcome-content'].hidden,true);
 me=401;win.emit('pageshow',{persisted:true});await settle();assert.equal(redirect,'/plus-account.html');assert.equal(nodes['welcome-content'].hidden,true);
 assert.match(read('member-welcome.html'),/member-welcome\.js\?v=3/);
 console.log('PASS: personalised welcome lifecycle, verified free versus unknown membership, stale response denial and existing sign-out destination');
 }

// Direct guest discovery keeps both established conversion paths available.
assert.match(page,/href="\/wellbeing-start\.html">Explore wellbeing/);
assert.match(page,/href="\/seren-sample\.html">Try a complimentary reflection with SEREN/);
assert.match(read('wellbeing-start.html'),/href="\/seren-sample\.html"/);
assert.match(read('seren-sample.html'),/href="\/wellbeing-start\.html#membership"/);
assert.match(read('seren-sample.html'),/No account or payment is needed/);
assert.doesNotMatch(page,/href="\/#wellbeing-showcase"/);
console.log('PASS: direct guest Wellbeing and SEREN discovery with existing membership handoff');

 // Match the actual PNG header and keep metadata consistent with the acquisition preview.
 {
 const png=fs.readFileSync(new URL('../'+decodeURIComponent(new URL(image).pathname.slice(1)),import.meta.url));
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 for(const [key,value] of [['og:image:secure_url',image],['og:image:type','image/png'],['og:image:width',String(png.readUInt32BE(16))],['og:image:height',String(png.readUInt32BE(20))]]){
  assert.equal((page.match(new RegExp('property="'+key+'"','g'))||[]).length,1,key);
  assert.ok(page.includes('property="'+key+'" content="'+value+'"'),key);
 }
 const alt=page.match(/property="og:image:alt" content="([^"]+)"/)[1];
 assert.ok(page.includes('name="twitter:image:alt" content="'+alt+'"'));
 console.log('PASS: Join preview dimensions match the actual image; secure URL, type and accessible metadata');
 }
