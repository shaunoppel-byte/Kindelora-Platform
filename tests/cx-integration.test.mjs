import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const candidate=read('qa/cx-homepage-candidate.html');
const legacy=read('experience-centre-preview.html');
const ids=s=>new Set([...s.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
test('compact homepage has five sections',()=>assert.equal([...candidate.matchAll(/<section\b/g)].length,5));
test('experience centre preserves checkout and original section identifiers',()=>{const found=ids(legacy);const removedCheckoutIds=new Set(["plus-monthly-choice","plus-annual-choice","plus-selection-summary","plus-availability","plus-checkout-button"]);for(const id of ids(read('qa/cx-original-homepage.html')))if(!removedCheckoutIds.has(id))assert.ok(found.has(id),id);assert.ok(found.has('plus-checkout-panel'));assert.doesNotMatch(legacy,/id="plus-checkout-button"/);assert.match(read('plus-checkout.html'),/id="checkout-submit"[^>]*disabled/);assert.ok(found.has('plus-checkout-panel'));});
test('discovery and preview internal file links resolve',()=>{for(const html of [candidate,read('index.html'),legacy,read('discover-products.html'),read('discover-plus.html')])for(const m of html.matchAll(/href="(\/[^"#?]*)(?:#[^"]*)?"/g)){if(m[1]==='/')continue;assert.ok(existsSync(new URL('../'+decodeURIComponent(m[1].slice(1)),import.meta.url)),m[1]);}});
test('public membership pricing is explicit without trial promises',()=>{const plus=read('discover-plus.html');assert.match(plus,/\$8\.99 USD/);assert.match(plus,/\$89\.99 USD/);assert.doesNotMatch(plus,/start your 7.day free trial/i);});

test('primary homepage is compact and includes compatibility routing',()=>{const home=read('index.html');assert.equal([...home.matchAll(/<section\b/g)].length,5);assert.match(home,/cx-legacy-route\.js/);});

test('all discovery surfaces retain mobile dock and PWA registration',()=>{for(const p of ['index.html','discover-products.html','discover-plus.html']){const h=read(p);assert.match(h,/class="kc-mobile-dock"/);assert.match(h,/cx-pwa\.js/);assert.match(h,/mobile-dock\.css/);}});

import vm from 'node:vm';
test('legacy routing preserves known anchors without forwarding query data',()=>{const script=read('assets/js/cx-legacy-route.js');for(const [hash,expected] of [['#membership','/experience-centre-preview.html#membership'],['#unknown',null],['#%ZZ',null]]){let actual=null;vm.runInNewContext(script,{location:{hash,search:'?token=synthetic',replace:v=>{actual=v}},document:{getElementById:()=>null},window:{addEventListener:()=>{}}});assert.equal(actual,expected);}});

// Compact migration must not drop the direct free registration or material customer disclosures.
test('all three public discovery pages retain registration, brand and legal/privacy/payment navigation',()=>{for(const path of ['index.html','discover-products.html','discover-plus.html']){const html=read(path);for(const href of ['/plus-account.html#register','/plus-account.html#login','/legal-company.html','/payment-information.html','/privacy.html','/terms.html','/contact.html','/experience-centre-preview.html#analytics-preferences'])assert.ok(html.includes('href="'+href+'"'),path+' '+href);assert.match(html,/src="\/icon\.svg"[^>]*alt=""/);assert.match(html,/Registration No\. 2026\/907492\/07/);assert.match(html,/Paid checkout is subject to merchant verification and final terms\./);assert.match(html,/class="[^"]*cx-guest-action/);}});
test('homepage exposes named Wellbeing Hub and KINDELORA REFLECT without advertising unreleased capabilities',()=>{const home=read('index.html');assert.match(home,/href="\/wellbeing-start\.html"><h3>Wellbeing Hub<\/h3>/);assert.match(home,/href="\/wellbeing\/reflect\.html"><h3>KINDELORA REFLECT<\/h3>/);assert.doesNotMatch(home,/Start your 7.day free trial/i);});
test('guest-only registration is hidden solely by existing verified member visibility state',()=>{assert.match(read('assets/css/cx-discovery.css'),/\.kc-plus-visible \.cx-guest-action\{display:none!important\}/);for(const p of ['index.html','discover-products.html','discover-plus.html'])assert.match(read(p),/verified-plus-identity\.js/);});

test('primary home retains an anonymous free moment and direct complimentary SEREN access',()=>{const h=read('index.html');assert.match(h,/href="\/experience-centre-preview\.html#daily">Explore a free moment/);assert.match(h,/href="\/seren-sample\.html">Listen to SEREN · Complimentary experience/);assert.match(h,/No account needed\./);});
test('every compact route exposes its own active navigation and retains the experience-centre privacy and payment boundaries',()=>{for(const file of ['index.html','discover-products.html','discover-plus.html']){const h=read(file);assert.match(h,/aria-current="page"/);assert.match(h,/experience-centre-preview\.html#analytics-preferences/);assert.doesNotMatch(h,/src="\/app\.js/)}const legacy=read('experience-centre-preview.html');assert.match(legacy,/src="\/app\.js/);assert.doesNotMatch(legacy,/id="plus-checkout-button"/);assert.match(read("plus-checkout.html"),/id="checkout-submit"[^>]*disabled/);});

// The archived comparison fixtures remain available to local CI only, never as customer-facing alternatives.
test("QA-only homepage fixtures return a private 404, real customer paths still pass through",async()=>{const {onRequest}=await import("../functions/_middleware.js");for(const path of ["/qa/cx-original-homepage.html","/qa/cx-homepage-candidate","/qa/cx-homepage-candidate.html/","/qa/%63x-original-homepage.html","/qa/CX-original-homepage.html"]){for(const method of ["GET","HEAD"]){let calls=0;const response=await onRequest({request:new Request("https://kindelora.pages.dev"+path,{method}),next:async()=>{calls++;return new Response("unexpected")}});assert.equal(calls,0,path);assert.equal(response.status,404,path);assert.equal(response.headers.get("Cache-Control"),"no-store, private");assert.equal(response.headers.get("X-Robots-Tag"),"noindex, nofollow");}}for(const path of ["/","/experience-centre-preview.html","/discover-products.html","/discover-plus.html","/wellbeing/reflect.html"]){let calls=0;const response=await onRequest({request:new Request("https://kindelora.pages.dev"+path),next:async()=>{calls++;return new Response("customer route")}});assert.equal(calls,1,path);assert.equal(response.status,200,path);}});

test('practice-led discovery preserves honest trial and PLUS calls to action',()=>{
 const home=read('index.html'),plus=read('discover-plus.html'),explore=read('discover-products.html'),practice=read('daily-practice.html');
 assert.match(home,/class="cta cx-guest-action" href="\/daily-practice\.html">Begin my free practice/);
 assert.match(home,/class="cta cx-member-action" hidden href="\/wellbeing\/member-hub\.html">Open My Wellbeing/);
 assert.match(home,/href="\/discover-plus\.html#trial-information">Discover your free 7-day trial/);
 for(const page of [home,plus])assert.doesNotMatch(page,/>[^<>]*(?:check (?:complimentary pass |seven-day trial )?availability)[^<>]*</i);
 assert.ok(home.indexOf('id="plus-benefits"')<home.indexOf('id="needs"'));
 assert.ok(plus.indexOf('id="trial-information"')<plus.indexOf('id="plus-benefits-heading"'));
 assert.match(plus,/id="cx-trial-available-link"[^>]*href="\/trial-checkout\.html" hidden/);
 assert.match(plus,/The PLUS trial is not available to start for this visit/);
 assert.match(explore,/href="\/daily-practice\.html"/);
 assert.match(practice,/No account, card or subscription needed/);
 assert.equal([...practice.matchAll(/<details class="cx-practice-moment" id="moment-[1-7]"/g)].length,7);
 assert.equal([...practice.matchAll(/class="cx-moment-prompt"/g)].length,7);
 assert.match(practice,/aria-current="location"/);
 for(const m of practice.matchAll(/href="(\/[^"#?]*)(?:#[^"]*)?"/g)){if(m[1]!=='/')assert.ok(existsSync(new URL('../'+m[1].slice(1),import.meta.url)),m[1]);}
 assert.doesNotMatch(practice,/<(?:form|textarea|input)\b/);
 assert.doesNotMatch(read('assets/js/cx-daily-practice.js'),/localStorage|sessionStorage|fetch\(|sendBeacon|indexedDB/);
});
test('trial availability script accepts only exact server-confirmed eligibility and fails closed',async()=>{
 const script=read('assets/js/cx-trial-discovery.js');
 const outcomes=[
  {status:200,data:{ok:true,trialAvailable:true,immediateOptionUnchanged:true},expected:true},
  {status:200,data:{ok:true,trialAvailable:false,immediateOptionUnchanged:true}},
  {status:200,data:{ok:true,trialAvailable:true,immediateOptionUnchanged:false}},
  {status:503,data:{ok:true,trialAvailable:true,immediateOptionUnchanged:true}},
  {status:200,data:{ok:'true',trialAvailable:true,immediateOptionUnchanged:true}},
  {status:200,malformed:true},
  {status:200,offline:true},
  {status:200,member:true},
 ];
 for(const outcome of outcomes){
  const status={textContent:''},link={hidden:true},events={},documentEvents={},calls=[];
  const document={getElementById:id=>id==='cx-trial-availability'?status:link,hidden:false,body:{classList:{contains:()=>!!outcome.member}},addEventListener:(k,f)=>{documentEvents[k]=f;}};
  vm.runInNewContext(script,{document,navigator:{onLine:!outcome.offline},window:{addEventListener:(k,f)=>{events[k]=f;}},AbortController,setTimeout,clearTimeout,fetch:async(url,opts)=>{calls.push([url,opts.method,opts.cache,opts.credentials]);return {ok:outcome.status===200,json:async()=>{if(outcome.malformed)throw Error('invalid');return outcome.data}}}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(link.hidden,!outcome.expected,JSON.stringify(outcome));
  assert.equal(calls.length,outcome.offline||outcome.member?0:1);
  if(calls.length)assert.deepEqual(calls[0],['/api/member/trial-live-checkout','GET','no-store','same-origin']);
  events.offline();assert.equal(link.hidden,true);assert.match(status.textContent,/not available/);
 }
});

test('PLUS clearly separates all seven released paid capability groups from complimentary experiences',()=>{
 const plus=read('discover-plus.html'),home=read('index.html'),welcome=read('member-welcome.html'),landing=read('wellbeing-start.html');
 const paid=plus.split('class="cx-complete-list">')[1].split('</ul>')[0];
 assert.deepEqual([...paid.matchAll(/data-plus-benefit="([^"]+)"/g)].map(m=>m[1]),['released-library','find-a-moment','evening','journeys','collections','monday','favourites']);
 for(const label of ['Breathe','Sleep','Reset','Meditate','Soundscapes','Daily Calm','7-, 14- or 30-day','Sleep Sanctuary','device-only, not synced','progress is not tracked','when narration is available','PLUS Favourites'])assert.ok(paid.includes(label),label);
 const free=plus.split('class="cx-free-value"')[1].split('</div>')[0];
 for(const href of ['/daily-practice.html','/seren-sample.html','/wellbeing/reflect.html','/affirmation-library.html','/kindness-studio.html','/my-kindelora.html','/special-moments.html'])assert.ok(free.includes('href="'+href+'"'),href);
 assert.match(free,/without PLUS/);assert.match(free,/verified free account/);
 assert.doesNotMatch(paid,/private journaling|vision board|automatic reminders|unlimited saved|background playback|guaranteed outcome/i);
 for(const plan of ['monthly','annual']){assert.ok(plus.includes('href="/plus-checkout.html?plan='+plan+'"'));assert.ok(landing.includes('href="/plus-checkout.html?plan='+plan+'"'));}
 assert.match(plus,/href="#trial-information"/);
 assert.match(welcome,/href="\/discover-plus\.html#plus-benefits-heading">Everything in My PLUS/);assert.match(welcome,/id="plus-member-benefits"[^>]* hidden/);
 assert.match(landing,/href="\/discover-plus\.html#plus-benefits-heading">See everything PLUS includes/);
 assert.ok(plus.indexOf('id="plus-benefits-heading"')<plus.indexOf('id="plans"'));
 const guestFree=home.split('class="cx-rhythm-links"')[1].split('</nav>')[0];
 for(const id of [4,3,6])assert.ok(guestFree.includes('href="/daily-practice.html#moment-'+id+'"'));
 for(const id of ['guided-journeys','sleep-sanctuary'])assert.ok(plus.includes('href="/wellbeing/member-hub.html#'+id+'"'));
 assert.doesNotMatch(plus,/<form\b|<input\b|start your 7.day free trial/i);
});
test('benefits map to existing released feature contracts, not aspirational additions',()=>{
 const hub=read('wellbeing/member-hub.html'),collections=read('wellbeing/listening-collections.html'),reflection=read('wellbeing/reflect.html'),monday=read('motivational-monday.html');
 for(const marker of ['id="guided-journeys"','id="sleep-sanctuary"','id="personal-library"','id="library-tools"','BREATHE','SLEEP','RESET','MEDITATE','SOUNDSCAPES','DAILY CALM','no progress is saved'])assert.ok(hub.includes(marker),marker);
 assert.match(collections,/device-only Wellbeing library/);assert.match(collections,/not synced, encrypted or shared/);
 assert.match(reflection,/does not accept or save your words/);assert.match(monday,/Listen when narration is available/);
 assert.match(read('functions/api/member/moments.js'),/member_special_moments/);assert.match(read('functions/api/member/favourites.js'),/verifyPlusEntitlement/);
});
