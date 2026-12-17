// The existing interactive content now renders on the public Experience Centre route; keep the original feature assertions.
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync('experience-centre-preview.html','utf8');
const published=JSON.parse(fs.readFileSync('affirmations/library.json','utf8')).items;
const staged=['expansion-batch-01.json','expansion-batch-02.json','expansion-batch-03.json','expansion-batch-04.json','expansion-batch-05.json'].flatMap(p=>JSON.parse(fs.readFileSync('affirmations/'+p,'utf8')).items);
const featured=published.slice(3);
const start=html.indexOf('id="free-affirmations"');
const end=html.indexOf('</section>',start);
const section=html.slice(start,end);
test('published gallery has exact approved card count',()=>{
 assert.ok(start>=0 && end>start);
 // Three inventory-backed PNG cards plus one separately rendered scenic free card.
 assert.equal(section.split('<article class="free-affirmation-card">').length-1,featured.length+1);
 assert.ok(section.includes('<h3>I am enough as I am</h3>'),'Missing fourth scenic free card');
 for(const item of published.slice(0,3))assert.ok(!section.includes('<h3>'+item.title+'</h3>'));
 for(const item of staged)assert.ok(!section.includes('<h3>'+item.title+'</h3>'),'Unpublished card leaked: '+item.id);
});
test('each published gallery card matches inventory and Plus Save disclosure',()=>{
 for(const item of featured){
  const titlePos=section.indexOf('<h3>'+item.title+'</h3>');
  assert.ok(titlePos>=0,'Missing '+item.id);
  const cardStart=section.lastIndexOf('<article class="free-affirmation-card">',titlePos);
  const cardEnd=section.indexOf('</article>',titlePos);
  const card=section.slice(cardStart,cardEnd);
  assert.ok(card.includes('src="'+item.image+'"'),'Image mismatch: '+item.id);
  assert.ok(card.includes(item.affirmation),'Wording mismatch: '+item.id);
  assert.ok(card.includes('href="'+item.download+'"'),'Download mismatch: '+item.id);
  assert.ok(card.includes('data-heart-type="affirmation"'),'Save type mismatch: '+item.id);
  assert.ok(card.includes('membership required'),'Missing Plus disclosure: '+item.id);
 }
});
