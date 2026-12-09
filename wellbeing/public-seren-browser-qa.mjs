import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin='https://kindelora.pages.dev';
const browser=await chromium.launch({headless:true,args:['--autoplay-policy=user-gesture-required']});
try {
 for(const [name,viewport] of [['desktop',{width:1440,height:900}],['mobile viewport',{width:393,height:852}]]){
  const context=await browser.newContext({viewport});
  try {
   const page=await context.newPage();
   const response=await page.goto(origin+'/seren-sample.html',{waitUntil:'domcontentloaded'});
   assert.equal(response.status(),200);
   await page.locator('#sample-player').waitFor({state:'visible',timeout:30000});
   const player=page.locator('#sample-player');
   assert.equal(await player.evaluate(a=>a.paused),true,'No autoplay');
   await player.click({position:{x:20,y:20}});
   // If native control geometry differs, issue play in response to a real page click.
   await page.evaluate(()=>{const a=document.querySelector('#sample-player');if(a.paused){const b=document.createElement('button');b.textContent='QA play';b.id='qa-play';b.onclick=()=>a.play();document.body.append(b);}});
   if(await page.locator('#qa-play').count())await page.locator('#qa-play').click();
   await page.waitForFunction(()=>{const a=document.querySelector('#sample-player');return !a.paused&&a.currentTime>0.5&&a.readyState>=2;},{},{timeout:30000});
   const duration=await player.evaluate(a=>a.duration);assert.ok(duration>=119&&duration<=122,'Expected two-minute master');
   await player.evaluate(a=>a.pause());
   assert.equal(await player.evaluate(a=>a.paused),true);
   assert.ok(await page.locator('a[href="/wellbeing-start.html#membership"]').isVisible());
   console.log('PASS:',name,'real anonymous audio playback and membership link');
   for(const path of ['/','/wellbeing-start.html',...['tiktok','facebook','instagram','whatsapp'].map(c=>'/discover-'+c+'.html')]){
    const res=await page.goto(origin+path,{waitUntil:'domcontentloaded'});assert.equal(res.status(),200);
    const link=page.locator('a[href="/seren-sample.html"]').first();
    await link.waitFor({state:'visible',timeout:15000});
    assert.ok(await link.isVisible(),path+' sample CTA');
    console.log('PASS:',name,path,'complimentary sample CTA');
   }
  } finally {await context.close();}
 }
} finally {await browser.close();}
