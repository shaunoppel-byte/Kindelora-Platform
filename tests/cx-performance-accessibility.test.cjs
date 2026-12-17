// The existing interactive content now renders on the public Experience Centre route; keep the original feature assertions.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
test('homepage has one high-priority Wellbeing hero; scenic cards remain lazy',()=>{
 const html=read('experience-centre-preview.html');
 const images=html.match(/<img\b[^>]*>/g);
 const hero=images.find(x=>x.includes('wb-hero-photo'));
 assert.match(hero,/fetchpriority="high"/);assert.match(hero,/loading="eager"/);
 assert.equal(images.filter(x=>x.includes('fetchpriority="high"')).length,1);
 for(const img of images.filter(x=>/\/assets\/(Lavender|Moonlit|Sunlit|Ethereal)/.test(x)&&x!==hero)){
  assert.match(img,/loading="lazy"/);assert.match(img,/fetchpriority="low"/);
 }
});
test('sanctuary includes keyboard skip target and restrained image priority',()=>{
 const html=read('wellbeing/member-hub.html');
 assert.match(html,/href="#wb-main">Skip to Wellbeing content/);
 assert.match(html,/<main id="wb-main" tabindex="-1">/);
 assert.match(html,/name="theme-color" content="#092d28"/);
 for(const img of html.match(/<img\b[^>]*>/g).filter(x=>x.includes('loading="lazy"')))assert.match(img,/fetchpriority="low"/);
});
test('player defers large images until verified session readiness and preserves closure guards',()=>{
 const html=read('wellbeing/private-player.html'),js=read('wellbeing/private-player.mjs');
 assert.match(html,/<img id="player-art" src="\/icon.svg"[^>]*hidden/);
 assert.match(html,/body:not\(\.session-ready\)\{background-image:radial-gradient/);
 assert.match(html,/@media\(max-width:350px\)/);
 assert.match(html,/prefers-reduced-data:reduce/);
 assert.match(js,/if\(!closed\)\{session=result\.session;[\s\S]*?classList\.add\('session-ready'\)/);
 assert.match(js,/else art\.src='\.\.\/assets\/Moonlit%20Alpine%20Lake%20Reflection-2\.png';art\.hidden=false/);
 assert.match(js,/addEventListener\('pagehide',end\)/);
 assert.match(js,/if\(document\.hidden\)end\(\)/);
});
