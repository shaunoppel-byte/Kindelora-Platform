// Real Chromium rendering, synthetic local membership only. Every request is intercepted.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
const root=new URL('../',import.meta.url),origin='https://kindelora.pages.dev';
const catalogue=[{id:'breathe-01',title:'Fixture quiet breath',duration:120},{id:'sleep-01',title:'Fixture gentle night',duration:300},{id:'soundscapes-01',title:'Fixture night rain',duration:601},{id:'daily-calm-01',title:'Fixture morning moment',duration:60}];
const allowed=new Set(['/kindness-studio.html','/wellbeing/member-hub.html','/wellbeing/listening-collections.html','/assets/js/kindness-studio.mjs','/assets/js/kindness-studio-model.mjs','/assets/js/signature-moment.mjs','/assets/js/verified-plus-identity.js','/assets/js/mobile-dock.mjs','/assets/css/mobile-dock.css','/assets/css/verified-plus-identity.css','/wellbeing/member-hub.mjs','/wellbeing/sanctuary-greeting.mjs','/wellbeing/catalogue-policy.mjs','/wellbeing/personal-library.mjs','/wellbeing/guided-journeys.mjs','/wellbeing/moment-discovery.mjs','/wellbeing/listening-collections.mjs','/icon.svg','/assets/css/reflect-phase1.css','/reflect-grow.svg','/assets/reflect-signature-hero.webp']);
const imageFiles=new Set(['Lavender Sunrise Over a Mountain Lake-1.png','Moonlit Alpine Lake Reflection-2.png','Sunlit Forest Path Through Verdant Woods-3.png','Ethereal Lotus at Sunset-4.png','Lavender Lake Sunrise Serenity-5.png']);
const browser=await chromium.launch({headless:true});
try{
 for(const width of [320,393,1440]){
  const context=await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
  const page=await context.newPage(),errors=[];let entitled=false,member='fixture-a',catalogueReads=0,writes=0;
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),json=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data),headers:{'Cache-Control':'no-store'}});
   if(u.origin!==origin)return route.abort();
   if(req.method()!=='GET'){writes++;return route.abort();}
   if(u.pathname==='/api/wellbeing/access')return json({available:entitled,entitled},entitled?200:403);
   if(u.pathname==='/api/member/entitlement')return json({authenticated:entitled,plus:entitled,memberId:member},entitled?200:403);
   if(u.pathname==='/api/member/preferences')return json({preferred_name:'QA Member'});
   if(u.pathname==='/api/plus/subscription')return json({active:entitled,reason:entitled?'active':'inactive'});
   if(u.pathname==='/api/wellbeing/catalogue'){catalogueReads++;return entitled?json({ok:true,sessions:catalogue.filter(s=>s.id.slice(0,-3)===u.searchParams.get('category'))}):json({ok:false},403);}
   const p=decodeURIComponent(u.pathname);const isImage=p.startsWith('/assets/')&&imageFiles.has(p.slice(8));
   if(!allowed.has(p)&&!isImage)return route.abort();
   const mime=p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':p.endsWith('.svg')?'image/svg+xml':p.endsWith('.png')?'image/png':p.endsWith('.webp')?'image/webp':'text/javascript';
   return route.fulfill({contentType:mime,body:readFileSync(new URL(p.slice(1),root)),headers:{'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"}});
  });
  const el=id=>page.locator('#'+id),click=id=>el(id).click(),overflow=async()=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'horizontal overflow at '+width);
  await page.goto(origin+'/kindness-studio.html');
  await el('recipient').fill('QA Friend');await el('card-theme').selectOption('gratitude');await click('template');await el('sender').fill('QA Sender');await click('preview');
  await page.waitForFunction(()=>!document.getElementById('download').disabled);
  assert.match(await el('card-readable').textContent(),/Dear QA Friend/);assert.match(await el('card-readable').textContent(),/QA Sender/);
  const event=page.waitForEvent('download');await click('download');const download=await event;
  const bytes=readFileSync(await download.path());assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(bytes.readUInt32BE(16),1080);assert.equal(bytes.readUInt32BE(20),1350);
  await overflow();await el('card-message').fill('Changed draft');assert.equal(await el('studio-preview').isVisible(),false);await click('clear');assert.equal(await el('recipient').inputValue(),'');
  assert.equal(await page.evaluate(()=>localStorage.length),0);
  await page.goto(origin+'/wellbeing/member-hub.html');await page.locator('.rf-launch-art img').evaluate(async img=>{img.loading='eager';await img.decode();});assert.equal(await page.locator('.rf-launch-art img').getAttribute('src'),'/assets/reflect-signature-hero.webp');assert.equal(await page.locator('.rf-launch-art img').evaluate(img=>img.naturalWidth),1086);assert.equal(await page.locator('.rf-launch-card').evaluate(node=>getComputedStyle(node).display),'grid');assert.equal(await page.locator('.rf-launch-card .rf-cta').getAttribute('href'),'/wellbeing/reflect.html');await overflow();await el('wb-access-action').waitFor();assert.equal(catalogueReads,0);assert.equal(await el('wb-experience-nav').isVisible(),false);
  entitled=true;await page.reload();await el('wb-experience-nav').waitFor();await el('wb-search').fill('gentle');assert.match(await el('session-count').textContent(),/^1 of 4/);
  assert.equal(await page.evaluate(()=>document.getElementById('library-tools').nextElementSibling.id),'sessions');await overflow();await click('wb-quick-sleep');assert.equal(await el('sleep-collection').getAttribute('open'),'');
  await el('sleep-duration').selectOption('5');assert.equal(await el('sleep-count').textContent(),'1 of 2 released evening recordings');
  await click('wb-quick-journey');assert.equal(await el('journey-disclosure').getAttribute('open'),'');await el('journey-days').selectOption('14');assert.equal(await el('journey-plan').locator('li').count(),14);await overflow();
  await page.goto(origin+'/wellbeing/listening-collections.html');await el('enable').waitFor();assert.equal(await el('editor').isVisible(),false);await click('enable');await el('editor').waitFor();
  await el('recording').selectOption('sleep-01');await click('add');await page.waitForFunction(()=>document.getElementById('summary').textContent.includes('1 saved'));
  await el('recording').selectOption('breathe-01');await click('add');await page.waitForFunction(()=>document.getElementById('summary').textContent.includes('2 saved'));
  await el('items').locator('li').nth(1).getByRole('button',{name:/Move up/}).click();await page.waitForFunction(()=>document.querySelector('#items li a')?.textContent.includes('quiet breath'));await overflow();
  member='fixture-b';await page.reload();await el('enable').waitFor();assert.equal(await el('editor').isVisible(),false);
  entitled=false;await page.reload();await el('retry').waitFor();assert.equal(await el('private').isVisible(),false);assert.equal(await el('items').locator('li').count(),0);
  assert.equal(writes,0);assert.deepEqual(errors,[]);await context.close();
  console.log('PASS '+width+'px Chromium: local PNG dimensions, draft clearing, denied access, adjacent results, sleep/guide navigation, ordered collections, account isolation and no horizontal overflow');
 }
}finally{await browser.close();}
