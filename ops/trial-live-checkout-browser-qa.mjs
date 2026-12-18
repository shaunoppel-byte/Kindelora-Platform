// Retired acquisition regression: verify old URLs show only card-free acquisition
// or authenticated legacy management. All traffic is isolated; no live requests.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const root=new URL('../',import.meta.url),read=p=>readFileSync(new URL(p,root)),origin='https://kindelora.pages.dev',ref='kin_live_trial_'+'a'.repeat(48);
const browser=await chromium.launch({headless:true});
try{
 for(const [width,height] of [[320,720],[393,852],[1440,900]]){
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage(),errors=[];
  let found=false,cancelled=false,statusCode=200,forbidden=0,cancels=0;
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
   if(u.origin!==origin||u.pathname==='/api/member/trial-live-checkout'){forbidden++;return route.abort();}
   if(u.pathname==='/api/member/trial-live-status'){
    assert.equal(req.method(),'GET');
    if(statusCode!==200)return json({ok:false},statusCode);
    if(!found)return json({ok:true,found:false});
    return json({ok:true,found:true,reference:ref,state:cancelled?'cancelled':'trial_active',canCancel:!cancelled});
   }
   if(u.pathname==='/api/member/trial-live-cancel'){assert.equal(req.method(),'POST');assert.deepEqual(req.postDataJSON(),{reference:ref,explicit:true});cancels++;cancelled=true;return json({ok:true,confirmed:true});}
   const files={'/trial-checkout.html':'text/html','/trial-checkout.js':'text/javascript','/trial-sandbox-qa.css':'text/css','/icon.svg':'image/svg+xml','/assets/kindelora-monday-cinematic-bg.webp':'image/webp'};
   if(files[u.pathname])return route.fulfill({status:200,contentType:files[u.pathname],body:read(u.pathname.slice(1))});
   return route.fulfill({status:404,body:''});
  });
  for(const plan of ['monthly','annual']){
   await page.goto(origin+'/trial-checkout.html?plan='+plan);
   assert.equal(await page.getByRole('link',{name:'Discover your free 7-day trial'}).getAttribute('href'),'/complimentary-pass.html');
   assert.equal(await page.locator('form, input[type=radio], input[type=checkbox]').count(),0);
   assert.equal(await page.locator('#cancel').isVisible(),false);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  statusCode=401;await page.locator('#inspect').click();await page.getByText('Sign in first to check your previous trial.').waitFor();
  statusCode=200;await page.locator('#inspect').click();await page.getByText('No previous PayFast trial arrangement was found for your account.').waitFor();
  found=true;await page.goto(origin+'/trial-checkout.html?reference='+ref+'#receipt=discarded');
  await page.getByText('Your previous trial is active.').waitFor();assert.equal(await page.evaluate(()=>location.hash),'');
  await page.locator('#cancel').click();await page.getByText('PayFast has confirmed cancellation of the previous trial.').waitFor();
  assert.equal(await page.locator('#cancel').isVisible(),false);assert.equal(cancels,1);
  assert.equal(forbidden,0);assert.deepEqual(errors,[]);await context.close();
 }
 console.log('Retired trial acquisition and preserved legacy management: 3 viewports passed');
}finally{await browser.close();}
