import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('REFLECT signature visual preserves six optional prompts and two rituals, no data capture',()=>{
 const html=read('wellbeing/reflect.html');
 assert.equal((html.match(/<details(?:\s[^>]*)?>/g)||[]).length,8);
 assert.doesNotMatch(html,/<(?:form|input|textarea|script)\b/i);
 assert.match(html,/does not accept or save your words, record audio/);
 assert.match(html,/private written journal is available/);
 assert.match(html,/Voice recording and personalised AI summaries are separate future experiences/);
 assert.match(html,/href="#moments"/);
 assert.match(html,/href="\/wellbeing\/reflect-keepsake.html"/);
 assert.match(html,/reflect-signature-hero\.webp/);
 assert.doesNotMatch(html,/rf-journal-still/);
 for(const id of ['free-reflection','moments','rituals','legacy']){assert.ok(html.includes('href="#'+id+'"'));assert.ok(html.includes('id="'+id+'"'));}
 assert.doesNotMatch(html,/reflect-grow\.svg/);
});
test('discovery cards use identical signature artwork and local versioned styling',()=>{
 for(const p of ['index.html','experience-centre-preview.html','wellbeing/member-hub.html','wellbeing-start.html']){
  const h=read(p);
  assert.match(h,/reflect-phase1\.css\?v=3/);
  assert.match(h,/class="rf-launch-art"><img src="\/assets\/reflect-signature-hero\.webp"/);
  assert.match(h,/href="\/wellbeing\/reflect\.html"/);
 }
 assert.match(read('my-kindelora.html'),/href="\/wellbeing\/reflect\.html"/);
 const css=read('assets/css/reflect-phase1.css');
 assert.match(css,/\.rf-hero-art\{grid-row:1/);
 assert.match(css,/\.rf-morning\{background-image:/);
 assert.match(css,/\.rf-evening\{background-image:/);
 assert.match(css,/@media print/);
});

test('founder-approved WebP hero is present and matches the exact optimised asset',()=>{const image=readFileSync(new URL('../assets/reflect-signature-hero.webp',import.meta.url));assert.equal(image.length,104148);assert.equal(image.subarray(0,4).toString(),'RIFF');assert.equal(image.subarray(8,12).toString(),'WEBP');assert.equal(createHash('sha256').update(image).digest('hex'),'4eb89f8be089f5c83730f10b4d247974955a1da4457d959f306d2ff25e273e32');});

test('approved cinematic keepsake preserves entire artwork, lazy loading and printable sample',()=>{
 const html=read('wellbeing/reflect.html'),css=read('assets/css/reflect-phase1.css'),sample=read('wellbeing/reflect-keepsake.html');
 assert.match(html,/reflect-phase1\.css\?v=4/);
 assert.match(html,/<img src="\/assets\/reflect-life-story\.webp" width="880" height="1100" alt="[^"]+" loading="lazy" decoding="async">/);
 assert.doesNotMatch(html,/class="rf-book-cover"/);
 assert.match(css,/\.rf-legacy \.rf-book-photo img\{[^}]*object-fit:contain/);
 assert.match(html,/href="\/wellbeing\/reflect-keepsake\.html"/);
 assert.match(sample,/class="rf-paper-cover"/);
 assert.match(sample,/Fictional sample/);
 assert.match(css,/@media print/);
 const image=readFileSync(new URL('../assets/reflect-life-story.webp',import.meta.url));
 assert.equal(image.length,107512);
 assert.equal(image.subarray(0,4).toString(),'RIFF');
 assert.equal(image.subarray(8,12).toString(),'WEBP');
 assert.equal(createHash('sha256').update(image).digest('hex'),'99d85f3728adcce9f8abfd2275954cbb07e87edb0489c7f1a9e805b3d6e70910');
});
