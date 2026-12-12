import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('REFLECT signature visual preserves six optional prompts and two rituals, no data capture',()=>{
 const html=read('wellbeing/reflect.html');
 assert.equal((html.match(/<details(?:\s[^>]*)?>/g)||[]).length,8);
 assert.doesNotMatch(html,/<(?:form|input|textarea|script)\b/i);
 assert.match(html,/does not accept or save your words, record audio/);
 assert.match(html,/personalised keepsakes are not available/);
 assert.match(html,/href="#moments"/);
 assert.match(html,/href="\/wellbeing\/reflect-keepsake.html"/);
 assert.match(html,/rf-journal-still/);
 assert.doesNotMatch(html,/reflect-grow\.svg/);
});
test('discovery cards use identical signature artwork and local versioned styling',()=>{
 for(const p of ['index.html','wellbeing/member-hub.html','wellbeing-start.html']){
  const h=read(p);
  assert.match(h,/reflect-phase1\.css\?v=2/);
  assert.match(h,/class="rf-launch-art"><img src="\/assets\/Sunlit%20Forest%20Path%20Through%20Verdant%20Woods-3\.png"/);
  assert.match(h,/href="\/wellbeing\/reflect\.html"/);
 }
 assert.match(read('my-kindelora.html'),/href="\/wellbeing\/reflect\.html"/);
 const css=read('assets/css/reflect-phase1.css');
 assert.match(css,/\.rf-hero-art\{grid-row:1/);
 assert.match(css,/\.rf-morning\{background-image:/);
 assert.match(css,/\.rf-evening\{background-image:/);
 assert.match(css,/@media print/);
});

test('approved layout navigation uses real, available reflection destinations',()=>{
 const h=read('wellbeing/reflect.html');
 const nav=h.match(/<nav class="rf-moment-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
 assert.ok(nav);
 assert.deepEqual([...nav.matchAll(/href="#([^"]+)"/g)].map(m=>m[1]),['free-reflection','moments','rituals','legacy']);
 for(const id of ['free-reflection','moments','rituals','legacy']) assert.ok(h.includes('id="'+id+'"'));
 assert.match(nav,/Sample keepsake/);assert.doesNotMatch(nav,/Journal Freely|Build Your Legacy/);
 assert.match(h,/reflect-phase1\.css\?v=3/);
 assert.match(h,/Complimentary prompts and rituals/);
 assert.match(read('assets/css/reflect-phase1.css'),/\.rf-reflect-intro \.rf-moment-nav\{display:grid/);
});
