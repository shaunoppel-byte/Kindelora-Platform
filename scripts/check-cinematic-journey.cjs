#!/usr/bin/env node
/* No-dependency regression contract for the film-aligned public journey.
   Checks source contracts; does not replace browser, visual or auth testing. */
const fs=require('node:fs');
const assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
const welcome=read('welcome.html');
const homepage=read('index.html');
const experience=read('experience-centre-preview.html');
const plus=read('discover-plus.html');
const vm=require('node:vm');
const library=read('affirmation-library.html');
const css=read('cinematic-brand.css');
const failures=[];
function check(name,fn){try{fn();console.log('PASS',name)}catch(e){failures.push(name+': '+e.message);console.error('FAIL',name,e.message)}}
check('welcome has accessible document language and mobile viewport',()=>{assert.match(welcome,/<html lang="en">/);assert.match(welcome,/name="viewport"/);assert.match(welcome,/<main\b/);assert.match(welcome,/<h1\b/);});
check('welcome includes real guest and membership paths',()=>{assert.match(welcome,/href="\/#daily"/);assert.match(welcome,/href="\/#plus-checkout-panel"/);assert.match(welcome,/href="\/affirmation-library\.html"/);assert.match(welcome,/No sign-in needed/);assert.match(welcome,/Create a verified account or sign in to explore membership options/);});
check('welcome paths retain root compatibility and real destinations',()=>{assert.match(homepage,/src="\/assets\/js\/cx-legacy-route\.js"/);for(const id of ['daily','plus-checkout-panel']){assert.ok(experience.includes('id="'+id+'"'));let redirect=null;vm.runInNewContext(read('assets/js/cx-legacy-route.js'),{location:{hash:'#'+id,replace:v=>{redirect=v}},document:{getElementById:()=>null},window:{addEventListener:()=>{}}});assert.equal(redirect,'/experience-centre-preview.html#'+id);}});
check('library and homepage have a route to welcome',()=>{assert.match(homepage,/href="\/welcome\.html"/);assert.match(library,/href="\/welcome\.html"/);});
check('all cinematic surfaces load shared brand tokens',()=>{for(const [name,html] of [['welcome',welcome],['homepage',homepage],['experience centre',experience],['library',library]])assert.match(html,/href="\/cinematic-brand\.css"/,name);for(const token of ['--kc-velvet','--kc-champagne','--kc-ivory'])assert.ok(css.includes(token),token);});
check('cinematic elements honor reduced-motion preference',()=>{assert.match(css,/@media\s*\(prefers-reduced-motion:\s*reduce\)/);assert.match(css,/animation:none!important/);});
check('visible keyboard focus style for welcome CTAs',()=>assert.match(css,/\.kc-button:focus-visible/));
check('mobile welcome pathways become single column',()=>assert.match(css,/\.kc-pathways\s*\{grid-template-columns:1fr/));
check('Plus routes to secure checkout with no fake sign-in',()=>{assert.match(homepage,/href="\/discover-plus\.html"/);assert.match(plus,/href="\/plus-checkout\.html\?plan=monthly"/);assert.match(plus,/href="\/plus-checkout\.html\?plan=annual"/);assert.doesNotMatch(plus,/href="\/experience-centre-preview\.html#plus-checkout-panel"/);const checkout=read('plus-checkout.html');assert.match(checkout,/Sign in to your verified account before continuing to payment/);assert.match(checkout,/id="checkout-submit"[^>]*disabled/);assert.match(checkout,/src="\/plus-checkout\.js\?/);assert.match(experience,/Your membership · Secure checkout/);assert.match(experience,/Sign in or create your verified account before continuing to secure payment/);assert.doesNotMatch(welcome,/<input[^>]+type="password"/i);});
check('no autoplay or fake payment on welcome',()=>{assert.doesNotMatch(welcome,/autoplay|<form\b|checkout\/pay/i);});
if(failures.length){console.error('\n'+failures.length+' cinematic contract checks failed');process.exitCode=1}else console.log('\n10 cinematic journey source-contract checks passed; browser/visual QA remains separate.');
