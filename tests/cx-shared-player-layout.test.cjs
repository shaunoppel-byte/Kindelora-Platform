// The existing interactive content now renders on the public Experience Centre route; keep the original feature assertions.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('shared session artwork uses an independent 16:9 frame and leaves controls above it',()=>{
 const html=read('wellbeing/private-player.html');
 assert.match(html,/<div id="player-art-frame" hidden><img id="player-art"[^>]+><\/div>/);
 assert.match(html,/#player-art-frame\{[^}]*position:relative;[^}]*width:min\(100%,320px\);height:auto;overflow:hidden/);
 assert.match(html,/#player-art-frame::before\{[^}]*padding-top:56\.25%/);
 assert.match(html,/#player-art\{display:block;position:absolute;inset:0;width:100%;height:100%;min-height:0;max-height:100%;object-fit:cover/);
 assert.ok(html.indexOf('id="player-extra"')<html.indexOf('id="player-art-frame"'));
 assert.ok(html.indexOf('id="elapsed-time"')<html.indexOf('id="player-art-frame"'));
 assert.match(html,/<audio id="player" controls preload="none" hidden/);
 assert.match(html,/\[hidden\]\{display:none!important\}/);
});
test('session frame follows existing verified readiness and clears on closure',()=>{
 const js=read('wellbeing/private-player.mjs');
 assert.match(js,/if\(!closed\)\{session=result\.session;[\s\S]*?art\.hidden=false;if\(artFrame\)artFrame\.hidden=false/);
 assert.match(js,/function end\(\)\{cancelTimer\(\);clearReading\(\);clearPersonal\(\);extra\.hidden=true;art\.hidden=true;if\(artFrame\)artFrame\.hidden=true/);
 assert.match(js,/audio\.removeAttribute\('src'\)/);
 assert.match(js,/if\(document\.hidden\)end\(\)/);
});
test('both hub surfaces constrain SEREN and category artwork independently of image dimensions',()=>{
 for(const page of ['wellbeing/member-hub.html','wellbeing/hub-preview.html']){
  const html=read(page);
  assert.match(html,/<div class="seren-media"><img class="seren-art"[^>]+><\/div>/);
  assert.match(html,/\.seren-media\{[^}]*height:0;padding-top:56\.25%;overflow:hidden/);
  assert.match(html,/\.seren-media \.seren-art\{position:absolute;inset:0;width:100%;height:100%;min-height:0;max-height:100%;object-fit:cover/);
  assert.match(html,/\.art\{display:block;position:relative;width:100%;height:0;padding-top:56\.25%;overflow:hidden\}/);
 }
});
test('three scenic home journey cards use independent frames with approved ratios',()=>{
 const html=read('experience-centre-preview.html');
 assert.equal([...html.matchAll(/<article class="visual-tile"><span class="visual-media"><img\b/g)].length,3);
 assert.match(html,/\.visual-tile \.visual-media\{[^}]*height:0;padding-top:55\.5556%;overflow:hidden/);
 assert.match(html,/\.visual-tile \.visual-media img\{display:block;position:absolute;inset:0;width:100%;height:100%;min-height:0;max-height:100%;object-fit:cover/);
 assert.match(html,/\.visual-tile \.visual-media\{padding-top:50%\}/);
});
