import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const candidate=read('qa/cx-homepage-candidate.html');
const legacy=read('experience-centre-preview.html');
const ids=s=>new Set([...s.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
test('compact homepage has five sections',()=>assert.equal([...candidate.matchAll(/<section\b/g)].length,5));
test('experience centre preserves checkout and original section identifiers',()=>{const found=ids(legacy);for(const id of ids(read('qa/cx-original-homepage.html')))assert.ok(found.has(id),id);assert.ok(found.has('plus-checkout-panel'));});
test('discovery and preview internal file links resolve',()=>{for(const html of [candidate,legacy,read('discover-products.html'),read('discover-plus.html')])for(const m of html.matchAll(/href="(\/[^"#?]*)(?:#[^"]*)?"/g)){if(m[1]==='/')continue;assert.ok(existsSync(new URL('../'+decodeURIComponent(m[1].slice(1)),import.meta.url)),m[1]);}});
test('public membership pricing is explicit without trial promises',()=>{const plus=read('discover-plus.html');assert.match(plus,/\$8\.99 USD/);assert.match(plus,/\$89\.99 USD/);assert.doesNotMatch(plus,/start your 7.day free trial/i);});

test('primary homepage is compact and includes compatibility routing',()=>{const home=read('index.html');assert.equal([...home.matchAll(/<section\b/g)].length,5);assert.match(home,/cx-legacy-route\.js/);});

test('all discovery surfaces retain mobile dock and PWA registration',()=>{for(const p of ['index.html','discover-products.html','discover-plus.html']){const h=read(p);assert.match(h,/class="kc-mobile-dock"/);assert.match(h,/cx-pwa\.js/);assert.match(h,/mobile-dock\.css/);}});

import vm from 'node:vm';
test('legacy routing preserves known anchors without forwarding query data',()=>{const script=read('assets/js/cx-legacy-route.js');for(const [hash,expected] of [['#membership','/experience-centre-preview.html#membership'],['#unknown',null],['#%ZZ',null]]){let actual=null;vm.runInNewContext(script,{location:{hash,search:'?token=synthetic',replace:v=>{actual=v}},document:{getElementById:()=>null},window:{addEventListener:()=>{}}});assert.equal(actual,expected);}});
