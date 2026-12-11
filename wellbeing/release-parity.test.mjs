import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
test('shared player distinguishes original recordings from Seren',async()=>{
 const [html,js]=await Promise.all([read('./private-player.html'),read('./private-player.mjs')]);
 assert.match(html,/id="narrator"/);
 assert.match(js,/KINDELORA · ORIGINAL RECORDING/);
 assert.match(js,/KINDELORA · SEREN/);
 assert.match(js,/session\.mode==='recorded'\|\|/);
});
test('private player and policy are network-only in PWA',async()=>{
 const sw=await read('../sw.js');
 assert.match(sw,/private-player\|member-hub\|private-session-client\|recorded-session\|catalogue-policy/);
 assert.match(sw,/classification==="wellbeing-network"/);
 assert.match(sw,/cache:"no-store"/);
});

test('new private experience modules are explicitly classified as network-only in PWA',async()=>{const sw=await read('../sw.js');assert.match(sw,/moment-discovery\|guided-journeys\|player-comfort\|listening-collections/);assert.match(sw,/const CACHE="kindelora-launch-v36"/);});

test('REFLECT public pages use the network-only wellbeing classification',async()=>{const sw=await read('../sw.js');assert.match(sw,/listening-collections\|reflect\|reflect-keepsake/);});
