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
