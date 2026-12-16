import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=file('introducing-kindelora.html');
test('public introduction executes only one local consent module and no embedded private surface',()=>{
 assert.deepEqual([...html.matchAll(/<script\b[^>]*>/gi)].map(x=>x[0]),['<script type="module" src="/assets/js/intro-analytics-consent.mjs">']);
 assert.doesNotMatch(html,/<(?:iframe|object|embed|form|input|textarea)\b|\son\w+\s*=|javascript:|https?:\/\//i);
 assert.match(html,/data-preference="granted"/);assert.match(html,/data-preference="denied"/);
});
test('public introduction links to existing experience without referrer',()=>{assert.match(html,/href="\/" rel="noreferrer"/);assert.match(html,/name="referrer" content="no-referrer"/);});
test('marketing collector remains absent from private and home documents',()=>{
 assert.doesNotMatch(file('index.html'),/intro-analytics-consent|marketing-pageview|beacon\.min\.js/);
 assert.match(file('assets/js/analytics-preferences.mjs'),/enabled:false/);
 assert.doesNotMatch(file('wellbeing/reflect.html'),/marketing-pageview|intro-analytics-consent/);
});
test('intro CSP permits only local script and connections',()=>{
 const headers=file('_headers');
 for(const route of ['/introducing-kindelora','/introducing-kindelora.html']){
  const block=headers.split('\n'+route+'\n')[1]?.split('\n/')[0];assert.ok(block);
  assert.match(block,/script-src 'self';/);assert.match(block,/connect-src 'self';/);
  assert.match(block,/form-action 'none'/);assert.match(block,/Referrer-Policy: no-referrer/);
  assert.doesNotMatch(block,/https:\/\//);
 }
});
