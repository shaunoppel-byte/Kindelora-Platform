#!/usr/bin/env node
// Static security contract for the shared website/installed-PWA Monday reader.
// This is not production entitlement, storage, audio-playback or release-GO evidence.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const page=read('motivational-monday.html');
const reader=read('monday-plus-reader.js');
const sw=read('sw.js');
const route=read('functions/api/member/monday/[id].js');
assert.match(page,/src="\/monday-plus-reader\.js"/);
assert.match(page,/id="message-text"/);
assert.match(page,/id="narration-audio" controls/);
const audioTag=page.match(/<audio\b[^>]*id="narration-audio"[^>]*>/)?.[0];
assert.ok(audioTag,'audio player missing');
assert.doesNotMatch(audioTag,/\bsrc\s*=/,'premium audio must not have a static source');
assert.match(reader,/credentials:'same-origin'/);
assert.match(reader,/cache:'no-store'/);
for(const code of [401,403,404])assert.match(reader,new RegExp('r\\.status==='+code));
assert.match(reader,/if\(!r\.ok\)/);
assert.match(reader,/audio\.src=endpoint\+'\?format=audio'/);
assert.match(reader,/textContent=value/,'render premium text as text, not injected HTML');
assert.match(route,/verifyPlusEntitlement/);
assert.match(route,/verifiedIdentitySubject:user\.id/);
assert.match(route,/PRIVATE_MONDAY_MEDIA/);
assert.match(route,/private, no-store/);
assert.match(sw,/url\.pathname\.startsWith\("\/api\/"\)/,'PWA must bypass API caching');
assert.ok(!JSON.parse(sw.match(/const ASSETS=(\[[^;]*\]);/s)[1]).includes('/motivational-monday.html'),'Monday page must not be precached');
console.log('PASS: website/PWA Monday reader uses private verified PLUS endpoint, no static audio source, no API precache');

const registry=JSON.parse(read('content/motivational-monday-registry.json'));
const december=registry.messages.find(m=>m.id==='mm-2026-12-07');
assert.ok(december);
assert.equal(december.publication_status,'corrective_text_released');
assert.equal(december.publication_date,'2026-12-07');
assert.equal(december.release_evidence.narration_verified,false);
assert.equal(december.release_evidence.historical_uniqueness_complete,false);
assert.match(page,/id="monday-library"/);
assert.match(page,/edition=mm-2026-12-07#weekly-message/);
assert.match(page,/edition=mm-2026-11-16#weekly-message/);
assert.match(reader,/Object\.hasOwn\(editions,requested\)/);
assert.match(reader,/data\?\.edition_id!==edition/);
assert.doesNotMatch(page,/Perhaps the most precious gift we can give someone/);
assert.doesNotMatch(reader,/Perhaps the most precious gift we can give someone/);
console.log('PASS: dated library previews, allowlisted edition navigation and protected full reflection');

assert.match(page,/id="monday-retry" hidden/);
assert.match(page,/body\.kc-plus-visible \.monday-join-link\{display:none!important\}/);
assert.match(page,/body\.kc-plus-visible \.monday-member-link\{display:inline-flex!important\}/);
assert.match(reader,/retry\?\.addEventListener\('click',load\)/);
assert.match(reader,/if\(loading\|\|document.hidden\|\|navigator.onLine===false\)return/);
console.log('PASS: member-aware navigation and retry preserve protected reader contract');

assert.match(reader,/method:'HEAD',credentials:'same-origin',cache:'no-store',redirect:'error'/);
assert.match(reader,/availability\.status===200/);
assert.match(reader,/Narration is not currently available/);
assert.match(route,/export async function onRequestHead/);
assert.doesNotMatch(page,/after secure PLUS membership launches/);
console.log('PASS: reflection text does not depend on audio availability; no stale membership launch claim');

assert.match(page,/\.layout\.monday-reading\{grid-template-columns:minmax\(0,1fr\)/);
assert.match(reader,/document.createElement\(isQuote\?'blockquote':'p'\)/);
assert.match(reader,/p\.textContent=value/);
assert.match(reader,/d\.authenticated!==true\|\|d\.plus!==true/);
assert.match(reader,/await verifiedKey\(\)!==key/);
assert.match(reader,/localStorage\.setItem\(key,JSON.stringify\(saved.includes\(edition\)/);
assert.match(reader,/window.addEventListener\('pagehide',resetPrivate\)/);
assert.match(reader,/navigator.share\(\{title:metadata.title,url:url.href\}\)/);
assert.doesNotMatch(reader,/navigator.share\([^;]*paragraphs/);
console.log('PASS: protected editorial display, account-scoped device bookmarks and link-only sharing');
