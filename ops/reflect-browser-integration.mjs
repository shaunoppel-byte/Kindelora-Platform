import {onRequestPost as login} from '../functions/api/member/login.js';
import {onRequestPost as logout} from '../functions/api/member/logout.js';
// Local Chromium measurement followed by in-process Pages handler tests.
import {measureFetchMetadata} from './reflect-browser-metadata.mjs';
import {onRequestGet as entitlement} from '../functions/api/member/entitlement.js';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {onRequest as middleware} from '../functions/_middleware.js';
import {memberSchema,fixtureMember} from './reflect-session-fixture.mjs';
import {random} from '../functions/api/member/_auth.js';
import {onRequestGet as trialGet,onRequestPost as trialPost} from '../functions/api/member/complimentary-trial.js';
import * as vault from '../functions/api/reflect/vault.js';
import * as entries from '../functions/api/reflect/entries.js';
import {onRequestPost as read} from '../functions/api/reflect/read.js';

const origin='https://1234abcd.kindelora.pages.dev';
const files=new Map([
 ['/assets/audio/reflect-phrases-v1.json','application/json'],
 ['/complimentary-pass.html','text/html'],
 ['/assets/js/complimentary-pass.js','text/javascript'],
 ['/assets/css/complimentary-pass.css','text/css'],
 ['/wellbeing/reflect-journal.html','text/html'],
 ['/assets/js/reflect-journal.js','text/javascript'],
 ['/assets/css/reflect-journal.css','text/css']
]);
const routes=new Map([
 ['GET /api/member/complimentary-trial',trialGet],['POST /api/member/complimentary-trial',trialPost],
 ['POST /api/member/login',login],['POST /api/member/logout',logout],
 ['GET /api/member/entitlement',entitlement],
 ['POST /api/reflect/read',read],['PUT /api/reflect/vault',vault.onRequestPut],
 ['DELETE /api/reflect/vault',vault.onRequestDelete],['POST /api/reflect/entries',entries.onRequestPost],
 ['DELETE /api/reflect/entries',entries.onRequestDelete]
]);
const source=path=>readFileSync(new URL('..'+path,import.meta.url),'utf8');
function fixture(sql){
 sql.exec('PRAGMA foreign_keys=ON');
 const base=memberSchema+` CREATE TABLE plus_customers(id TEXT PRIMARY KEY,identity_subject TEXT);
 CREATE TABLE plus_subscriptions(customer_id TEXT,brand TEXT,status TEXT,current_period_end TEXT);
 CREATE TABLE plus_orders(customer_id TEXT,brand TEXT,status TEXT);`;
 sql.exec(base);
 sql.exec(source('/ops/founder-plus-schema.sql'));
 sql.exec(source('/ops/plus-trial-schema.sql'));
 sql.exec(source('/ops/reflect-preview-permit.sql'));
 sql.prepare('INSERT INTO reflect_preview_permit VALUES(1,?,?,?)').run(origin,Date.now(),Date.now()+600000);
 sql.exec(source('/ops/complimentary-plus-trial-schema.sql'));
 const db={prepare(q){return {bind(...args){return wrap(q,args)},...wrap(q,[])}}};
 db.batch=async statements=>{
  sql.exec('BEGIN');
  try{
   const results=[];
   for(const stmt of statements)results.push(await stmt.run());
   sql.exec('COMMIT');
   return results;
  }catch(error){sql.exec('ROLLBACK');throw error;}
 };
 function wrap(q,args){
  const call=(fn)=>{const s=sql.prepare(q);return /\?\d/.test(q)?s[fn](Object.fromEntries(args.map((v,i)=>['?'+(i+1),v]))):s[fn](...args)};
  return {async first(){return call('get')||null},async run(){if(/^SELECT /i.test(q))return {success:true,results:call('all')};const r=call('run');return {success:true,meta:{changes:r.changes}}},async all(){return {success:true,results:call('all')}}};
 }
 const env={DB:db,MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:random(),REFLECT_PREVIEW_MODE:'synthetic-only',REFLECT_PREVIEW_TRIAL_MODE:'synthetic-only',
  KINDELORA_COMPLIMENTARY_TRIAL_ENABLED:'true',KINDELORA_COMPLIMENTARY_TRIAL_DB_VERIFIED:'true',
  KINDELORA_COMPLIMENTARY_TRIAL_CLAIMS_ENABLED:'true',KINDELORA_WELLBEING_RELEASE_APPROVED:'true'};
 return env;
}
async function journey(browser,width,metadata){
 const sql=new DatabaseSync(':memory:');
 const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
 try{
  const env=fixture(sql);
  const id='offline-member-one',owner=await fixtureMember(env,id),other=await fixtureMember(env,'offline-member-two');
  const enroll=memberId=>sql.prepare('INSERT INTO reflect_preview_accounts SELECT ?,origin,issued_ms,expires_ms FROM reflect_preview_permit').run(memberId);
  enroll(id);enroll('offline-member-two');
  const marker='Private synthetic 界 '+width;
  let code='';const failures=[];
  const statuses=[];
  await context.route('**/*',async route=>{
   try{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin||url.search&&url.pathname.startsWith('/api/'))throw Error();
    if(url.pathname==='/fixture'&&req.method()==='GET')return await route.fulfill({contentType:'text/html',body:'<!doctype html><title>Offline fixture</title>'});
    if(files.has(url.pathname)&&req.method()==='GET'){
     if(url.pathname.endsWith('reflect-phrases-v1.json')){
      const headers=await req.allHeaders();
      assert.equal(url.search,'');assert.ok(!headers.cookie&&!headers.referer);
     }
     return await route.fulfill({contentType:files.get(url.pathname)+'; charset=utf-8',body:source(url.pathname)});
    }
    if(['/assets/js/cx-pwa.js','/icon.svg','/manifest.webmanifest','/favicon.ico','/assets/reflect-signature-hero.webp'].includes(url.pathname))return await route.abort();
    const handler=routes.get(req.method()+' '+url.pathname);
    if(!handler)throw Error();
    const body=req.postDataBuffer(),headers=await req.allHeaders();
    if(handler===trialGet||handler===trialPost){
     // An intercepted request may precede Chromium's network metadata.
     // Only replay a measured value for a verified same-origin form request.
     const frame=new URL(req.frame().url());
     assert.equal(frame.origin,url.origin);
     assert.equal(frame.pathname,'/complimentary-pass.html');
     assert.equal(req.resourceType(),'fetch');
     if(!('sec-fetch-site' in headers)){
      assert.equal(metadata.get(req.method()),'same-origin');
      headers['sec-fetch-site']=metadata.get(req.method());
     }
     assert.equal(headers['sec-fetch-site'],'same-origin');
    }
    const request=new Request(req.url(),{method:req.method(),headers,body});
    const result=await middleware({env,request,next:()=>handler({request,env})});
    assert.match(result.headers.get('cache-control'),/no-store/);
    const response=await result.text();
    if(handler===trialGet||handler===trialPost){
     const state=JSON.parse(response).state;
     if(!['eligible','active','ended'].includes(state))failures.push('unexpected trial response '+result.status);
    }
    const wire=JSON.stringify(headers)+String(body)+response;
    assert.ok(!wire.includes(marker)&&(!code||!wire.includes(code)));
    statuses.push(result.status);
    await route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:response});
   }catch(error){failures.push('route '+route.request().resourceType()+' '+error.name);await route.abort();}
  });
  const page=await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror',error=>{failures.push('page '+error.name)});
  const el=name=>page.locator('#'+name);
  const open=()=>page.goto(origin+'/wellbeing/reflect-journal.html');
  await page.goto(origin+'/fixture');
  const authenticate=async credentials=>{
   const status=await page.evaluate(async data=>{
    const reply=await fetch(data?'/api/member/login':'/api/member/logout',{
     method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},
     body:JSON.stringify(data||{})
    });
    return reply.status;
   },credentials);
   assert.equal(status,200);
   const cookies=(await context.cookies(origin+'/api/reflect/read')).filter(c=>c.name==='kindelora_session');
   assert.equal(cookies.length,credentials?1:0);
   if(credentials){
    const [c]=cookies;
    assert.ok(c.secure&&c.httpOnly&&c.sameSite==='Strict'&&c.path==='/api'&&c.domain===new URL(origin).hostname);
    assert.equal(await page.evaluate(()=>document.cookie.includes('kindelora_session')),false);
   }
   assert.equal(sql.prepare('SELECT COUNT(*) n FROM member_sessions').get().n,credentials?1:0);
  };
  const pass=()=>page.goto(origin+'/complimentary-pass.html');
  const claim=async()=>{
   await pass();
   await el('pass-start').waitFor().catch(error=>{
    console.log('Trial readiness',statuses,failures);
    throw error;
   });
   const before=sql.prepare('SELECT count(*) n FROM plus_complimentary_trials').get().n;
   await el('pass-start button').click();
   assert.equal(sql.prepare('SELECT count(*) n FROM plus_complimentary_trials').get().n,before);
   await el('pass-start input').check();
   await el('pass-start button').click();
   await el('pass-active').waitFor();
   assert.equal(sql.prepare('SELECT count(*) n FROM plus_complimentary_trials WHERE expires_ms-accepted_ms=604800000').get().n,before+1);
  };
  await authenticate(owner);
  await claim();
  await open();
  await el('journal-status').filter({hasText:'temporarily unavailable'}).waitFor();
  assert.equal(statuses.at(-1),503);
  const ddl=source('/migrations/20261219_reflect_phase2a.sql');
  sql.exec(ddl);
  await page.reload();
  await el('create-vault').click();
  code=await el('recovery-code').textContent();
  assert.equal(code.length,48);
  await el('backup-copy').fill(code);
  await el('check-backup').click();
  await el('backup-ack').check();
  await el('confirm-vault').click();
  await el('entry-text').fill(marker);
  await el('save-entry').click();
  await el('entries article').waitFor();
  sql.exec(ddl);
  const stored=JSON.stringify(sql.prepare('SELECT * FROM reflect_entries JOIN reflect_vaults USING(member_id)').all());
  assert.ok(!stored.includes(marker)&&!stored.includes(code));
  assert.equal(sql.prepare('SELECT count(*) n FROM reflect_entries').get().n,1);
  await el('review-week').click();
  await el('build-recap').click();
  await el('recap-text').filter({hasText:'look back at your week'}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  page.once('dialog',async dialog=>{
   if(dialog.type()==='confirm'&&dialog.message().includes('unencrypted MP3'))await dialog.accept();
   else {failures.push('unexpected dialog');await dialog.dismiss();}
  });
  const audioDownload=page.waitForEvent('download');
  await el('recap-file').click();
  const mp3=await audioDownload;
  assert.equal(mp3.suggestedFilename(),'kindelora-reflect.mp3');
  const bytes=readFileSync(await mp3.path());
  assert.ok(bytes.length>5000&&bytes[0]===255&&bytes[1]===243);
  await mp3.delete();
  await el('back-library').click();
  assert.equal(await el('recap-text').textContent(),'');
  await el('review-history').click();
  await el('history-message').filter({hasText:'at least two months'}).waitFor();
  assert.ok(await el('history-periods').isHidden());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await el('history-toggle').click();
  assert.ok(await el('history-panel').isHidden());
  await el('back-library').click();
  // Simulate lifecycle events. This is not a physical device attestation.
  await el('entry-text').fill(marker+' pause');
  await page.evaluate(()=>document.dispatchEvent(new Event('freeze')));
  await el('journal-status').filter({hasText:'app was paused'}).waitFor();
  assert.equal(await el('entry-text').inputValue(),'');
  assert.equal(await el('entries article').count(),0);
  assert.ok(await el('journal-panel').isHidden());
  await page.evaluate(()=>document.dispatchEvent(new Event('resume')));
  await el('recovery-input').waitFor();
  assert.equal(await el('recovery-input').inputValue(),'');
  await el('recovery-input').fill(code);
  await el('unlock-vault').click();
  await el('entries article').filter({hasText:marker}).waitFor();
  assert.ok(await page.evaluate(async()=>{
   const empty=storage=>storage.length===0;
   return empty(localStorage)&&empty(sessionStorage)&&(await indexedDB.databases()).length===0&&
    (await caches.keys()).length===0;
  }));
  // Exercise real Chromium offline/online transitions with an open vault.
  // The network is isolated by the existing in-process Pages fixture.
  await el('entry-text').fill(marker+' offline draft');
  await el('library-search').fill('synthetic');
  const beforeDisconnect=statuses.length;
  await context.setOffline(true);
  await el('journal-status').filter({hasText:'offline'}).waitFor();
  assert.equal(await el('entry-text').inputValue(),'');
  assert.equal(await el('library-search').inputValue(),'');
  assert.equal(await el('entries article').count(),0);
  assert.ok(await el('unlock-panel').isHidden());
  assert.equal(statuses.length,beforeDisconnect);
  await context.setOffline(false);
  await el('recovery-input').waitFor();
  assert.equal(await el('recovery-input').inputValue(),'');
  assert.ok(await el('journal-panel').isHidden());
  assert.deepEqual(statuses.slice(beforeDisconnect),[200,200]);
  await el('recovery-input').fill(code);
  await el('unlock-vault').click();
  await el('entries article').filter({hasText:marker}).waitFor();
  assert.equal(await el('entry-text').inputValue(),'');
  assert.equal(sql.prepare('SELECT count(*) n FROM reflect_entries WHERE revision=1').get().n,1);
  console.log('PASS REFLECT offline lock, online recheck and saved-only recovery at',width);
  // An already open editor must clear private data at the next denied save.
  // Alternate individual withdrawal and withdrawal of the whole deployment.
  const revokeWindow=width===320||width===390||width===412||width===768;
  if(revokeWindow)sql.exec('DELETE FROM reflect_preview_permit');
  else sql.prepare('DELETE FROM reflect_preview_accounts WHERE member_id=?').run(id);
  assert.equal(sql.prepare('SELECT count(*) n FROM reflect_preview_accounts').get().n,revokeWindow?0:1);
  await el('entry-text').fill(marker+' unsaved');
  await el('save-entry').click();
  await el('journal-status').filter({hasText:'Access has changed'}).waitFor();
  assert.equal(await el('entry-text').inputValue(),'');
  assert.equal(await el('entries article').count(),0);
  assert.ok(await el('journal-panel').isHidden());
  assert.equal(await el('recovery-input').inputValue(),'');
  assert.ok(JSON.stringify(sql.prepare('SELECT * FROM reflect_entries JOIN reflect_vaults USING(member_id)').all())===stored);
  if(revokeWindow){
   sql.prepare('INSERT INTO reflect_preview_permit VALUES(1,?,?,?)').run(origin,Date.now(),Date.now()+300000);
   enroll('offline-member-two');
  }
  enroll(id);
  await authenticate(null);
  await authenticate(other);
  await claim();
  await open();
  await el('create-vault').waitFor();
  assert.ok(!await page.content().then(html=>html.includes(marker)));
  await authenticate(null);
  await authenticate(owner);
  await pass();
  await el('pass-active summary').click();
  await el('pass-end input').check();
  await el('pass-end button').click();
  await el('pass-expired').waitFor();
  await page.reload();
  await el('pass-expired').waitFor();
  assert.ok(await el('pass-start').isHidden());
  assert.equal(sql.prepare('SELECT count(*) n FROM plus_complimentary_trials WHERE ended_ms IS NOT NULL').get().n,1);
  await open();
  await el('recovery-input').fill(code);
  await el('unlock-vault').click();
  await el('entries article').filter({hasText:marker}).waitFor();
  assert.ok(await el('entry-form').isHidden());
  page.once('dialog',async dialog=>{
   if(dialog.type()==='confirm'&&dialog.message().includes('unencrypted JSON file'))await dialog.accept();
   else {failures.push('unexpected dialog');await dialog.dismiss();}
  });
  const download=page.waitForEvent('download');
  await el('export-journal').click();
  const file=await download;
  const json=readFileSync(await file.path(),'utf8');
  await file.delete();
  assert.ok(!json.includes(code)&&JSON.parse(json).entries[0].text===marker);
  await el('lock-vault').click();
  await el('delete-vault').click();
  await el('delete-phrase').fill('DELETE');
  await el('confirm-delete').click();
  await el('journal-status').filter({hasText:'Vault and private entries deleted'}).waitFor();
  for(const table of ['reflect_entries','reflect_vaults','plus_orders','plus_subscriptions','plus_trial_reservations']){
   assert.equal(sql.prepare('SELECT count(*) n FROM '+table).get().n,0);
  }
  await authenticate(null);
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#journal-status').textContent.includes('Sign in'));
  assert.equal(statuses.at(-1),401);
  assert.deepEqual(statuses.filter(status=>status!==200),[503,revokeWindow?403:401,401]);
  assert.deepEqual(failures,[]);
  const audit=()=>sql.prepare(source('/ops/reflect-release-check.sql')).get();
  assert.equal(audit().sessions_total,0);
  sql.exec('DELETE FROM reflect_preview_permit; DELETE FROM members');
  assert.ok(Object.values(audit()).every(value=>value===0));
  console.log('PASS REFLECT card-free consent, activation, early end and no restart at',width);
  console.log('PASS REFLECT login/logout, simulated freeze/resume and privacy cleanup at',width);
  console.log('PASS offline REFLECT browser, revocation and Pages handlers at',width);
 }finally{await context.close();sql.close();}
}
const browser=await chromium.launch({executablePath:process.env.BROWSER_BIN||undefined});
try{
 const metadata=await measureFetchMetadata(browser);
 for(const width of [320,360,390,393,412,430,768,1440])await journey(browser,width,metadata);
}
finally{await browser.close();}
