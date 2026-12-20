// Run with Node 24 and Playwright. No listener, remote DB or live HTTP.
import {onRequestGet as entitlement} from '../functions/api/member/entitlement.js';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {onRequest as middleware} from '../functions/_middleware.js';
import {hash,random} from '../functions/api/member/_auth.js';
import {startComplimentaryTrial,endComplimentaryTrial} from '../functions/_lib/plus-complimentary-trial.mjs';
import * as vault from '../functions/api/reflect/vault.js';
import * as entries from '../functions/api/reflect/entries.js';
import {onRequestPost as read} from '../functions/api/reflect/read.js';

const origin='https://1234abcd.kindelora.pages.dev';
const files=new Map([
 ['/wellbeing/reflect-journal.html','text/html'],
 ['/assets/js/reflect-journal.js','text/javascript'],
 ['/assets/css/reflect-journal.css','text/css']
]);
const routes=new Map([
 ['GET /api/member/entitlement',entitlement],
 ['POST /api/reflect/read',read],['PUT /api/reflect/vault',vault.onRequestPut],
 ['DELETE /api/reflect/vault',vault.onRequestDelete],['POST /api/reflect/entries',entries.onRequestPost],
 ['DELETE /api/reflect/entries',entries.onRequestDelete]
]);
const source=path=>readFileSync(new URL('..'+path,import.meta.url),'utf8');
function fixture(sql){
 sql.exec('PRAGMA foreign_keys=ON');
 const base=`CREATE TABLE members(id TEXT PRIMARY KEY,email_normalized TEXT,email_verified_at TEXT,disabled_at TEXT);
 CREATE TABLE member_sessions(token_hash TEXT PRIMARY KEY,member_id TEXT,expires_at TEXT);
 CREATE TABLE plus_customers(id TEXT PRIMARY KEY,identity_subject TEXT);
 CREATE TABLE plus_subscriptions(customer_id TEXT,brand TEXT,status TEXT,current_period_end TEXT);
 CREATE TABLE plus_orders(customer_id TEXT,brand TEXT,status TEXT);
 CREATE TABLE plus_complimentary_grants(member_id TEXT,brand TEXT,revoked_at TEXT);
 CREATE TABLE plus_trial_reservations(member_id TEXT,brand TEXT);`;
 sql.exec(base);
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
 const env={DB:db,MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:random(),REFLECT_PREVIEW_MODE:'synthetic-only',
  KINDELORA_COMPLIMENTARY_TRIAL_ENABLED:'true',KINDELORA_COMPLIMENTARY_TRIAL_DB_VERIFIED:'true',
  KINDELORA_COMPLIMENTARY_TRIAL_CLAIMS_ENABLED:'true',KINDELORA_WELLBEING_RELEASE_APPROVED:'true'};
 return env;
}
async function account(sql,env,id){
 const token=random();
 sql.prepare('INSERT INTO members VALUES(?,?,?,NULL)').run(id,id+'@example.invalid',new Date().toISOString());
 sql.prepare('INSERT INTO member_sessions VALUES(?,?,?)').run(await hash(token+env.MEMBER_AUTH_PEPPER),id,new Date(Date.now()+600000).toISOString());
 assert.equal((await startComplimentaryTrial({env,user:{id}})).state,'active');
 return {name:'kindelora_session',value:token,domain:new URL(origin).hostname,path:'/api',secure:true,httpOnly:true,sameSite:'Strict'};
}
async function journey(browser,width){
 const sql=new DatabaseSync(':memory:');
 const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
 try{
  const env=fixture(sql);
  const id='offline-member-one',owner=await account(sql,env,id),other=await account(sql,env,'offline-member-two');
  const enroll=memberId=>sql.prepare('INSERT INTO reflect_preview_accounts SELECT ?,origin,issued_ms,expires_ms FROM reflect_preview_permit').run(memberId);
  enroll(id);enroll('offline-member-two');
  const marker='Private synthetic 界 '+width;
  let code='';const failures=[];
  const statuses=[];
  await context.route('**/*',async route=>{
   try{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin||url.search&&url.pathname.startsWith('/api/'))throw Error();
    if(files.has(url.pathname)&&req.method()==='GET'){
     return await route.fulfill({contentType:files.get(url.pathname)+'; charset=utf-8',body:source(url.pathname)});
    }
    if(['/manifest.webmanifest','/favicon.ico','/assets/reflect-signature-hero.webp'].includes(url.pathname))return await route.abort();
    const handler=routes.get(req.method()+' '+url.pathname);
    if(!handler)throw Error();
    const body=req.postDataBuffer(),headers=await req.allHeaders();
    const request=new Request(req.url(),{method:req.method(),headers,body});
    const result=await middleware({env,request,next:()=>handler({request,env})});
    assert.match(result.headers.get('cache-control'),/no-store/);
    const response=await result.text();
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
  await context.addCookies([owner]);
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
  await context.addCookies([other]);
  await page.reload();
  await el('create-vault').waitFor();
  assert.ok(!await page.content().then(html=>html.includes(marker)));
  await context.addCookies([owner]);
  assert.equal((await endComplimentaryTrial({env,user:{id}})).state,'ended');
  assert.notEqual((await startComplimentaryTrial({env,user:{id}})).state,'active');
  await page.reload();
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
  await context.clearCookies();
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#journal-status').textContent.includes('Sign in'));
  assert.equal(statuses.at(-1),401);
  assert.deepEqual(statuses.filter(status=>status!==200),[503,revokeWindow?403:401,401]);
  assert.deepEqual(failures,[]);
  console.log('PASS offline REFLECT browser, revocation and Pages handlers at',width);
 }finally{await context.close();sql.close();}
}
const browser=await chromium.launch({executablePath:process.env.BROWSER_BIN||undefined});
try{for(const width of [320,360,390,393,412,430,768,1440])await journey(browser,width);}
finally{await browser.close();}
