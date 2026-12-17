const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
test('GP-21 wellbeing guide branding retains safety disclosure',()=>{
 for(const page of ['wellbeing/member-hub.html','wellbeing/hub-preview.html']){
  const html=read(page);
  assert.match(html,/Your digital wellbeing guide\./);
  assert.match(html,/Not a healthcare professional\./);
  assert.doesNotMatch(html,/Your AI wellbeing guide\./i);
 }
});
test('GP-21 device voice preview uses accurate benefit-led copy',()=>{
 const html=read('wellbeing/preview.html');
 assert.match(html,/Enable device voice preview/);
 assert.doesNotMatch(html,/Enable local AI voice preview/i);
});
test('GP-21 public entry page omits internal configuration labels',()=>{
 for(const page of ['index.html','discover-products.html','discover-plus.html','experience-centre-preview.html'])assert.doesNotMatch(read(page),/production checkout configuration/i);
});
test('GP-21 canonical policy remains inherited',()=>{
 assert.match(read('GROUP_ARCHITECTURE_PRINCIPLES.md'),/GP-21 — Benefit-led customer-facing terminology/);
});
