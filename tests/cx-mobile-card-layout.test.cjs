// The existing interactive content now renders on the public Experience Centre route; keep the original feature assertions.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const home=fs.readFileSync('experience-centre-preview.html','utf8');
const hub=fs.readFileSync('wellbeing/member-hub.html','utf8');
test('six homepage cards each have an independent, bounded image frame',()=>{
 const grid=home.match(/<ul class="wb-home-grid"[\s\S]*?<\/ul>/)[0];
 const cards=[...grid.matchAll(/<a class="wb-card" data-wb-category="([^"]+)" href="([^"]+)"><span class="wb-card-media">(<img\b[^>]+>)<\/span><span class="wb-card-copy">/g)];
 assert.equal(cards.length,6);
 assert.deepEqual(cards.map(x=>x[1]),['breathe','sleep','reset','meditate','daily-calm','soundscapes']);
 for(const c of cards){assert.equal(c[2],'/#plus-checkout-panel');assert.match(c[3],/loading="lazy"/);assert.match(c[3],/width="1648" height="928"/);}
 assert.match(home,/\.wb-card-media\{[^}]*position:relative;[^}]*height:0;padding-top:62\.5%;flex:none;overflow:hidden/);
 assert.match(home,/\.wb-card-media img\{[^}]*position:absolute;inset:0;width:100%;height:100%;min-height:0;max-height:100%;object-fit:cover/);
 assert.match(home,/@media\(max-width:760px\)\{[^\n]*\.wb-card-media\{padding-top:56\.25%\}/);
});
test('member sanctuary image wrappers reserve space independently of intrinsic dimensions',()=>{
 assert.equal([...hub.matchAll(/<div class="art(?: [^"]+)?"><img\b/g)].length,6);
 assert.match(hub,/\.art\{display:block;position:relative;width:100%;height:0;padding-top:56\.25%;overflow:hidden\}/);
 assert.match(hub,/\.art img\{display:block;position:absolute;inset:0;width:100%;height:100%;min-height:0;max-height:100%;object-fit:cover\}/);
});
test('compact mobile header preserves accessible touch target and mobile dock',()=>{
 assert.match(home,/header nav\{padding:7px 12px;gap:8px\}/);
 assert.match(home,/header \.mobile-nav summary\{min-height:44px;padding:7px 13px\}/);
 assert.match(home,/kc-mobile-dock/);
 assert.match(home,/id="wb-free-moment"/);
});
