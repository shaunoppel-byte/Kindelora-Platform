import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {onRequestGet as vaultGet,onRequestPut as vaultPut,onRequestDelete as vaultDelete} from '../functions/api/reflect/vault.js';
import {onRequestGet as entriesGet,onRequestPost as entriesPost,onRequestDelete as entriesDelete} from '../functions/api/reflect/entries.js';
import {hash} from '../functions/api/member/_auth.js';

const migration=readFileSync(new URL('../migrations/20261219_reflect_phase2a.sql',import.meta.url),'utf8');
const origin='https://kindelora.pages.dev';

function fixture(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(`PRAGMA foreign_keys=ON; CREATE TABLE members(id TEXT PRIMARY KEY,email_normalized TEXT UNIQUE,email_verified_at TEXT,disabled_at TEXT); CREATE TABLE member_sessions(token_hash TEXT PRIMARY KEY,member_id TEXT,expires_at TEXT); CREATE TABLE plus_customers(id TEXT PRIMARY KEY,identity_subject TEXT); CREATE TABLE plus_subscriptions(customer_id TEXT,brand TEXT,status TEXT,current_period_end TEXT); CREATE TABLE plus_complimentary_grants(member_id TEXT,brand TEXT,revoked_at TEXT); CREATE TABLE plus_trial_reservations(member_id TEXT,brand TEXT);`);
 sql.exec(migration);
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
 async function envFor(memberId='reflect-member'){
  const pepper='fixture-only-reflect-pepper-0123456789';
  sql.prepare('INSERT INTO members(id,email_normalized,email_verified_at,disabled_at) VALUES(?,?,?,NULL)').run(memberId,memberId+'@example.invalid',new Date(Date.now()-1000).toISOString());
  sql.prepare('INSERT INTO plus_customers(id,identity_subject) VALUES(?,?)').run('plus-'+memberId,memberId);
  sql.prepare("INSERT INTO plus_subscriptions(customer_id,brand,status,current_period_end) VALUES(?,'KIN','active',?)").run('plus-'+memberId,new Date(Date.now()+86400000).toISOString());
  const token=memberId==='reflect-member-a'?'a'.repeat(64):memberId==='reflect-member-b'?'b'.repeat(64):'c'.repeat(64);
  sql.prepare('INSERT INTO member_sessions(token_hash,member_id,expires_at) VALUES(?,?,?)').run(await hash(token+pepper),memberId,new Date(Date.now()+86400000).toISOString());
  return {env:{DB:db,REFLECT_JOURNAL_RELEASE_APPROVED:'true',MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:pepper,PAYFAST_SANDBOX_DB:{}},cookie:'kindelora_session='+token};
 }
 return {sql,db,envFor};
}

test('vault migration and ciphertext-only API isolate members',async()=>{
 const {sql,envFor}=fixture();
 const a=await envFor('reflect-member-a'),b=await envFor('reflect-member-b');
 const request=(cookie,method='GET',body,extra={})=>new Request(origin+'/api/reflect/vault',{method,headers:{origin,cookie,'content-type':'application/json',...extra},body:body===undefined?undefined:typeof body==='string'?body:JSON.stringify(body)});
 const vault={wrappedKey:'ab'.repeat(36),salt:'cd'.repeat(32),iv:'ef'.repeat(12),kdfIterations:250000};
 let r=await vaultPut({request:request(a.cookie,'PUT',vault),env:a.env});assert.equal(r.status,200);
 const vaultId=(await r.json()).vaultId;
 r=await vaultGet({request:request(a.cookie),env:a.env});assert.equal(r.status,200);assert.equal((await r.json()).available,true);
 r=await vaultGet({request:request(b.cookie),env:b.env});assert.equal(r.status,200);assert.equal((await r.json()).available,false);
 const entry={entryId:'reflect-'+ '1'.repeat(32),revision:1,iv:'01'.repeat(12),ciphertext:'02'.repeat(34)};
 r=await entriesPost({request:new Request(origin+'/api/reflect/entries',{method:'POST',headers:{origin,cookie:a.cookie,'x-reflect-vault':vaultId,'content-type':'application/json'},body:JSON.stringify(entry)}),env:a.env});assert.equal(r.status,200);
 r=await entriesGet({request:new Request(origin+'/api/reflect/entries',{headers:{origin,cookie:b.cookie}}),env:b.env});assert.equal((await r.json()).entries.length,0);
 r=await entriesGet({request:new Request(origin+'/api/reflect/entries',{headers:{origin,cookie:a.cookie,'x-reflect-vault':vaultId}}),env:a.env});assert.equal((await r.json()).entries.length,1);
 r=await entriesPost({request:new Request(origin+'/api/reflect/entries',{method:'POST',headers:{origin,cookie:a.cookie,'x-reflect-vault':vaultId,'content-type':'application/json'},body:JSON.stringify(entry)}),env:a.env});assert.equal(r.status,409);
 r=await entriesDelete({request:new Request(origin+'/api/reflect/entries',{method:'DELETE',headers:{origin,cookie:a.cookie,'x-reflect-vault':vaultId,'content-type':'application/json'},body:JSON.stringify({entryId:entry.entryId,revision:1})}),env:a.env});assert.equal(r.status,200);
 const preview=await (await vaultGet({request:request(a.cookie,'GET',undefined,{'x-reflect-delete-preview':'1'}),env:a.env})).json();
 r=await vaultDelete({request:request(a.cookie,'DELETE',undefined,{'x-reflect-delete-confirmation':preview.confirmation}),env:a.env});assert.equal(r.status,200);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_vaults').get().n,0);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_entries').get().n,0);
});

test('REFLECT API rejects invalid origin, unauthenticated access and plaintext-bearing entries',async()=>{
 const {envFor}=fixture();const {env,cookie}=await envFor();
 let r=await entriesGet({request:new Request(origin+'/api/reflect/entries',{headers:{origin:'https://example.invalid',cookie}}),env});assert.equal(r.status,403);
 r=await entriesGet({request:new Request(origin+'/api/reflect/entries',{headers:{origin}}),env});assert.equal(r.status,401);
 r=await entriesPost({request:new Request(origin+'/api/reflect/entries',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({entryId:'reflect-'+'1'.repeat(32),revision:1,iv:'01'.repeat(12),ciphertext:'02'.repeat(34),title:'plain text'})}),env});assert.equal(r.status,400);
});

test('a second setup cannot replace the original recovery envelope',async t=>{
 const {sql,envFor}=fixture();t.after(()=>sql.close());
 const {env,cookie}=await envFor();
 const body={wrappedKey:'ab'.repeat(48),salt:'cd'.repeat(32),iv:'ef'.repeat(12),kdfIterations:250000};
 const put=payload=>vaultPut({env,request:new Request(origin+'/api/reflect/vault',{
  method:'PUT',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(payload)
 })});
 assert.equal((await put(body)).status,200);
 assert.equal((await put({...body,wrappedKey:'ba'.repeat(48)})).status,409);
 assert.equal(sql.prepare('SELECT wrapped_key FROM reflect_vaults').get().wrapped_key,body.wrappedKey);
});

import {onRequestPost as privateRead} from '../functions/api/reflect/read.js';
import {onRequest as middleware} from '../functions/_middleware.js';

test('bodyless reads pass middleware and preserve origin, session and membership checks',async t=>{
 const {sql,envFor}=fixture();t.after(()=>sql.close());
 const {env,cookie}=await envFor();
 const read=(headers,body)=> {
  const request=new Request(origin+'/api/reflect/read',{method:'POST',headers,body});
  return middleware({request,env,next:()=>privateRead({request,env})});
 };
 for(const target of ['vault','entries']){
  const h={'x-reflect-read':target};
  const get=target==='vault'?vaultGet:entriesGet;
  assert.equal((await get({env,request:new Request(origin+'/api/reflect/'+target,{headers:{cookie}})})).status,403);
  for(const extra of [{},{origin:'null'},{origin:'https://example.invalid'}]){
   assert.equal((await read({...h,cookie,...extra})).status,403);
  }
  assert.equal((await read({...h,origin})).status,401);
  const result=await read({...h,origin,cookie});
  assert.equal(result.status,200);
  assert.match(result.headers.get('cache-control'),/no-store/);
  assert.deepEqual(await result.json(),target==='vault'?{available:false}:{entries:[]});
  assert.equal((await read({...h,origin,cookie},'{}')).status,400);
 }
 assert.equal((await read({origin,cookie,'x-reflect-read':'delete'})).status,400);
 sql.exec('DELETE FROM plus_subscriptions');
 assert.equal((await read({origin,cookie,'x-reflect-read':'vault'})).status,401);
});

test('private reads accept stream EOF and deny payloads, ambiguous framing and broken streams',async t=>{
 const {sql,envFor}=fixture();t.after(()=>sql.close());
 const {env,cookie}=await envFor();
 for(const target of ['vault','entries']){
  const make=(extra={},source={start:c=>c.close()},search='')=>new Request(origin+'/api/reflect/read'+search,{
   method:'POST',headers:{origin,cookie,'x-reflect-read':target,...extra},
   body:new ReadableStream(source),duplex:'half'
  });
  const status=async request=>(await privateRead({env,request})).status;
  assert.equal(await status(make()),200);
  assert.equal(await status(make({'content-length':'0'})),200);
  assert.equal(await status(make({origin:'null'})),403);
  assert.equal(await status(make({cookie:''})),401);
  assert.equal(await status(make({},undefined,'?extra=1')),400);
  for(const extra of [{'content-length':'1'},{'content-length':'00'},{'transfer-encoding':'chunked'}]){
   assert.equal(await status(make(extra)),400);
  }
  let cancelled=false;
  assert.equal(await status(make({'content-length':'0'},{
   start:c=>c.enqueue(new Uint8Array([1])),cancel(){cancelled=true}
  })),400);
  assert.equal(cancelled,true);
  assert.equal(await status(make({},{start:c=>c.error(Error('interrupted'))})),400);
  const used=make();await used.text();
  assert.equal(await status(used),400);
  const locked=make(),reader=locked.body.getReader();
  assert.equal(await status(locked),400);
  reader.releaseLock();
 }
});

import {runInNewContext} from 'node:vm';
import {onRequestGet as entitlement} from '../functions/api/member/entitlement.js';

// Exercise the shipped script with synthetic DOM events and real handler responses.
// Model browser requests without an Origin header on GET. No network or D1 account.
async function screen(t,voicePreview=false){
 const {sql,envFor}=fixture();t.after(()=>sql.close());
 const {env,cookie}=await envFor();
 const html=readFileSync(new URL('../wellbeing/reflect-journal.html',import.meta.url),'utf8');
 const script=readFileSync(new URL('../assets/js/reflect-journal.js',import.meta.url),'utf8');
 const element=()=>({
  focus(){},listeners:{},dataset:{},children:[],value:'',textContent:'',
  addEventListener(name,fn){this.listeners[name]=fn;},
  fire(name='click'){return this.listeners[name]({preventDefault(){}});},
  replaceChildren(...nodes){this.children=nodes;},append(...nodes){this.children.push(...nodes);}
 });
 const nodes=new Map();
 for(const [tag,id] of html.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)){
  nodes.set(id,{...element(),hidden:/\bhidden\b/.test(tag),disabled:/\bdisabled\b/.test(tag)});
 }
 const by=id=>nodes.get(id);
 by('entry-form').reset=()=>{
  for(const name of ['entry-date','entry-text','entry-title'])by(name).value='';
  by('entry-kind').value='free';
 };
 by('entry-form').reset();
 const document={...element(),hidden:false,getElementById:by,createElement:element,querySelector:element};
  const window=element(),calls=[],control={};
 if(voicePreview){
  window.location={origin:"https://1234abcd.kindelora.pages.dev"};
  document.featurePolicy={allowsFeature:name=>name==="microphone"};
 }
 async function fetch(path,opts){
  if(path==='/assets/audio/reflect-phrases-v1.json'&&control.pack)return control.pack(opts);
  const method=opts.method||'GET';
  const headers=new Headers(opts.headers);
  headers.set('cookie',cookie);
  if(method!=='GET')headers.set('origin',origin);
  const request=new Request(origin+path,{...opts,headers});
  calls.push({path,method,opts});
  const handler=({'GET /api/member/entitlement':entitlement,'POST /api/reflect/read':privateRead,
   'DELETE /api/reflect/vault':vaultDelete,'PUT /api/reflect/vault':vaultPut,'DELETE /api/reflect/entries':entriesDelete,'POST /api/reflect/entries':entriesPost})[method+' '+path];
  if(!handler)throw Error('Unexpected request');
  const response=await middleware({env,request,next:()=>handler({env,request})});
  if(path==='/api/reflect/entries'&&method==='POST'&&control.loseResponse){
   control.loseResponse=false;
   throw Error('Synthetic response lost after commit');
  }
  if(method==='PUT'&&control.replaceSetup)sql.prepare('UPDATE reflect_vaults SET salt=?').run('ff'.repeat(32));
  if(method==='PUT'&&control.lostSetup)throw Error('Synthetic setup response lost');
  if(control.failVault&&headers.get('x-reflect-read')==='vault')throw Error('Synthetic vault read unavailable');
  if(control.failRead&&headers.get('x-reflect-read')==='entries')throw Error('Read interrupted');
  if(control.hold===headers.get('x-reflect-read'))await control.wait;
  return response;
 }
 runInNewContext(script,{document,window,fetch,crypto,TextEncoder,TextDecoder,Uint8Array,URL,Blob,setTimeout});
 await t.waitFor(()=>assert.equal(by('setup-panel').hidden,false));
 return {by,sql,calls,document,window,control};
}

test('journal script creates only after backup, saves privately, locks and reopens',async t=>{
 const {by,sql,calls}=await screen(t);
 await by('create-vault').fire();
 const code=by('recovery-code').textContent;
 assert.match(code,/^[a-f0-9]{48}$/);
 await by('confirm-vault').fire();
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_vaults').get().n,0);
 by('backup-ack').checked=true;
 await by('backup-ack').fire('change');
 await by('confirm-vault').fire();
 assert.equal(by('journal-panel').hidden,false);
 assert.equal(by('recovery-code').textContent,'');
 by('entry-text').value='A private synthetic entry';
 by('entry-title').value='Synthetic title';
 await by('entry-form').fire('submit');
 assert.equal(by('journal-status').textContent,'Private reflection saved.');
 await by('lock-vault').fire();
 assert.equal(by('entry-text').value,'');
 assert.equal(by('entry-title').value,'');
 assert.equal(by('entry-form').dataset.entryId,undefined);
 assert.equal(by('entries').children.length,0);
 by('recovery-input').value=code;
 await by('unlock-vault').fire();
 assert.equal(by('entries').children[0].children[2].textContent,'A private synthetic entry');
 assert.ok(!JSON.stringify(calls).includes(code));
 assert.ok(!JSON.stringify(calls).includes('A private synthetic entry'));
 for(const {path,opts} of calls.filter(c=>c.path.startsWith('/api/reflect/'))){
  assert.equal(opts.mode,'same-origin');
  assert.equal(opts.cache,'no-store');
  assert.equal(opts.redirect,'error');
  if(path==='/api/reflect/read')assert.equal(opts.method,'POST');
 }
});

test('cancelling setup and hiding the page remove recovery material',async t=>{
 const {by,document,sql}=await screen(t);
 await by('create-vault').fire();
 await by('cancel-setup').fire();
 assert.equal(by('recovery-code').textContent,'');
 await by('create-vault').fire();
 by('recovery-input').value='temporary';
 document.hidden=true;
 await document.fire('visibilitychange');
 assert.equal(by('recovery-code').textContent,'');
 assert.equal(by('recovery-input').value,'');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_vaults').get().n,0);
});

test('locking during a delayed unlock cannot reopen a hidden journal',async t=>{
 const {by,control,window}=await screen(t);
 await by('create-vault').fire();
 const code=by('recovery-code').textContent;
 by('backup-ack').checked=true;
 await by('confirm-vault').fire();
 await by('lock-vault').fire();
 by('recovery-input').value=code;
 control.hold='vault';
 let resume;
 control.wait=new Promise(resolve=>{resume=resolve;});
 const pending=by('unlock-vault').fire();
 await window.fire('pagehide');
 resume();
 await pending;
 assert.equal(by('journal-panel').hidden,true);
 assert.equal(by('recovery-input').value,'');
 assert.equal(by('entries').children.length,0);
});

test('wrong code keeps the journal locked and session expiry clears a draft',async t=>{
 const {by,sql}=await screen(t);
 await by('create-vault').fire();
 const code=by('recovery-code').textContent;
 by('backup-ack').checked=true;
 await by('confirm-vault').fire();
 await by('lock-vault').fire();
 by('recovery-input').value=(code[0]==='0'?'1':'0')+code.slice(1);
 await by('unlock-vault').fire();
 assert.equal(by('journal-panel').hidden,true);
 assert.equal(by('recovery-input').value,'');
 by('recovery-input').value=code.toUpperCase();
 await by('unlock-vault').fire();
 assert.equal(by('journal-panel').hidden,false);
 sql.exec('DELETE FROM member_sessions');
 by('entry-text').value='Unsaved private draft';
 await by('entry-form').fire('submit');
 assert.equal(by('journal-panel').hidden,true);
 assert.equal(by('entry-text').value,'');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_entries').get().n,0);
});

test('two competing setup attempts keep exactly one complete envelope',async t=>{
 const {sql,envFor}=fixture();t.after(()=>sql.close());
 const {env,cookie}=await envFor();
 const keys=['aa','bb'].map(pair=>({wrappedKey:pair.repeat(48),salt:pair.repeat(32),iv:pair.repeat(12),kdfIterations:250000}));
 const responses=await Promise.all(keys.map(body=>vaultPut({env,request:new Request(origin+'/api/reflect/vault',{
  method:'PUT',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(body)
 })})));
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
 const winner=keys[responses.findIndex(r=>r.status===200)];
 const row=sql.prepare('SELECT wrapped_key,salt,iv FROM reflect_vaults').get();
 assert.deepEqual({...row},{wrapped_key:winner.wrappedKey,salt:winner.salt,iv:winner.iv});
});

test('active card-free trial can open the vault without a paid subscription or order',async t=>{
 const {sql,envFor}=fixture();t.after(()=>sql.close());
 const {env,cookie}=await envFor();
 sql.exec('DELETE FROM plus_subscriptions; DELETE FROM plus_customers;');
 sql.exec(readFileSync(new URL('../ops/complimentary-plus-trial-schema.sql',import.meta.url),'utf8'));
 const now=Date.now()-1000;
 sql.prepare('INSERT INTO plus_complimentary_trials(member_id,accepted_ms,expires_ms,terms_version) VALUES(?,?,?,?)')
   .run('reflect-member',now,now+604800000,'kin-card-free-trial-v1');
 Object.assign(env,{KINDELORA_COMPLIMENTARY_TRIAL_ENABLED:'true',KINDELORA_COMPLIMENTARY_TRIAL_DB_VERIFIED:'true',
   KINDELORA_COMPLIMENTARY_TRIAL_CLAIMS_ENABLED:'false'});
 const read=()=>privateRead({env,request:new Request(origin+'/api/reflect/read',{
  method:'POST',headers:{origin,cookie,'x-reflect-read':'vault'}
 })});
 assert.equal((await read()).status,200);
 sql.prepare('UPDATE plus_complimentary_trials SET ended_ms=?').run(now+1);
 assert.equal((await read()).status,401);
});

async function ownerFixture(t){
 const {envFor,sql}=fixture();t.after(()=>sql.close());
 const a=await envFor('reflect-member-a'),b=await envFor('reflect-member-b');
 const vault={wrappedKey:'ab'.repeat(48),salt:'cd'.repeat(32),iv:'ef'.repeat(12),kdfIterations:250000};
 const item={entryId:'reflect-'+'9'.repeat(32),revision:1,iv:'12'.repeat(12),ciphertext:'34'.repeat(40)};
 function call(handler,session,method='GET',body,extra={}){
  const request=new Request(origin+'/api/reflect/'+([vaultGet,vaultDelete,vaultPut].includes(handler)?'vault':'entries'),{
   method,headers:{origin,cookie:session.cookie,'content-type':'application/json',...(session.vaultId?{'x-reflect-vault':session.vaultId}:{}),...extra},
   body:body===undefined?undefined:JSON.stringify(body)
  });
  return handler({request,env:session.env});
 }
 for(const user of [a,b]){
  const created=await call(vaultPut,user,'PUT',vault);
  assert.equal(created.status,200);
  user.vaultId=(await created.json()).vaultId;
  assert.equal((await call(entriesPost,user,'POST',{...item,ciphertext:user===a?item.ciphertext:'56'.repeat(40)})).status,200);
 }
 sql.exec("UPDATE plus_subscriptions SET status='cancelled',current_period_end='2020-01-01T00:00:00.000Z'");
 return {a,b,sql,call,vault,item};
}

async function deletionHeaders(call,owner){
 const preview=await (await call(vaultGet,owner,'GET',undefined,{'x-reflect-delete-preview':'1'})).json();
 assert.match(preview.confirmation,/^[a-f0-9]{64}$/);
 assert.deepEqual(Object.keys(preview).sort(),['available','confirmation','count','vaultId']);
 return {'x-reflect-delete-confirmation':preview.confirmation};
}

test('former members retain only their own vault, entry reads and deletion',async t=>{
 const {a,b,call,item,vault,sql}=await ownerFixture(t);
 const data=await (await call(vaultGet,a)).json();
 assert.equal(data.readOnly,true);
 const page=await (await call(entriesGet,a)).json();
 assert.equal(page.readOnly,true);
 assert.equal(page.entries.length,1);
 assert.equal(page.entries[0].ciphertext,item.ciphertext);
 assert.equal((await call(vaultPut,a,'PUT',vault)).status,401);
 assert.equal((await call(entriesPost,a,'POST',{...item,revision:2})).status,401);
 assert.equal((await call(entriesPost,a,'POST',{...item,entryId:'reflect-'+'8'.repeat(32)})).status,401);
 assert.equal((await call(entriesDelete,a,'DELETE',{entryId:item.entryId,revision:1})).status,200);
 assert.equal((await call(vaultDelete,a,'DELETE',undefined,await deletionHeaders(call,a))).status,200);
 assert.equal((await call(vaultGet,a)).status,401);
 assert.equal((await call(vaultPut,a,'PUT',vault)).status,401);
 assert.equal((await (await call(entriesGet,b)).json()).entries[0].ciphertext,'56'.repeat(40));
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_vaults').get().n,1);
});

test('duplicate cookies, invalid origins and revoked sessions cannot use owner access',async t=>{
 const {a,b,call,sql}=await ownerFixture(t);
 assert.equal((await call(entriesGet,a,'GET',undefined,{cookie:a.cookie+'; '+b.cookie})).status,401);
 assert.equal((await call(vaultDelete,a,'DELETE',undefined,{origin:'https://example.invalid'})).status,403);
 sql.exec('DELETE FROM member_sessions');
 for(const [handler,method] of [[vaultGet,'GET'],[entriesGet,'GET'],[vaultDelete,'DELETE'],[entriesDelete,'DELETE']]){
  assert.equal((await call(handler,a,method)).status,401);
 }
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_entries').get().n,2);
});

test('vault deletion rolls back vault removal on a database failure',async t=>{
 const {a,sql,call}=await ownerFixture(t);
 sql.exec("CREATE TRIGGER reject_delete BEFORE DELETE ON reflect_entries BEGIN SELECT RAISE(ABORT,'synthetic'); END;");
 assert.equal((await call(vaultDelete,a,'DELETE',undefined,await deletionHeaders(call,a))).status,503);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_entries').get().n,2);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_vaults').get().n,2);
});

test('a stale editor cannot write an orphan entry after vault deletion',async t=>{
 const {a,sql,call,item}=await ownerFixture(t);
 sql.exec("UPDATE plus_subscriptions SET status='active',current_period_end='2099-01-01T00:00:00.000Z'");
 assert.equal((await call(vaultDelete,a,'DELETE',undefined,await deletionHeaders(call,a))).status,200);
 assert.equal((await call(entriesPost,a,'POST',item)).status,409);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_entries').get().n,1);
});

test('cancelled memberships retain writing through the paid period',async t=>{
 const {a,sql,call,item}=await ownerFixture(t);
 sql.exec("UPDATE plus_subscriptions SET current_period_end='2099-01-01T00:00:00.000Z'");
 assert.equal((await (await call(vaultGet,a)).json()).readOnly,false);
 assert.equal((await call(entriesPost,a,'POST',{...item,revision:2})).status,200);
});

test('expired card-free owner can unlock but cannot extend writing access',async t=>{
 const {a,sql,call,item}=await ownerFixture(t);
 sql.exec('DELETE FROM plus_subscriptions; DELETE FROM plus_customers;');
 sql.exec(readFileSync(new URL('../ops/complimentary-plus-trial-schema.sql',import.meta.url),'utf8'));
 const start=Date.now()-604801000;
 sql.prepare('INSERT INTO plus_complimentary_trials(member_id,accepted_ms,expires_ms,terms_version) VALUES(?,?,?,?)')
   .run('reflect-member-a',start,start+604800000,'kin-card-free-trial-v1');
 Object.assign(a.env,{KINDELORA_COMPLIMENTARY_TRIAL_ENABLED:'true',KINDELORA_COMPLIMENTARY_TRIAL_DB_VERIFIED:'true'});
 assert.equal((await (await call(vaultGet,a)).json()).readOnly,true);
 assert.equal((await call(entriesPost,a,'POST',{...item,revision:2})).status,401);
 assert.equal((await (await call(entriesGet,a)).json()).entries.length,1);
});

test('offline clears the open journal and reconnect checks membership without unlocking',async t=>{
 const {by,window,calls}=await screen(t);
 await by('create-vault').fire();
 by('backup-ack').checked=true;
 await by('confirm-vault').fire();
 by('entry-text').value='Temporary writing';
 const before=calls.length;
 window.navigator={onLine:false};
 await window.fire('offline');
 assert.equal(by('entry-text').value,'');
 assert.equal(by('journal-panel').hidden,true);
 assert.equal(by('unlock-panel').hidden,true);
 assert.equal(calls.length,before);
 window.navigator.onLine=true;
 await window.fire('online');
 await t.waitFor(()=>assert.equal(by('unlock-panel').hidden,false));
 assert.equal(by('journal-panel').hidden,true);
 assert.deepEqual(calls.slice(before).map(x=>x.path),['/api/member/entitlement','/api/reflect/read']);
});

test('reconnection in a hidden tab waits for visibility and clears unconfirmed codes',async t=>{
 const {by,window,document,calls}=await screen(t);
 await by('create-vault').fire();
 const before=calls.length;
 document.hidden=true;
 await window.fire('offline');
 assert.equal(by('recovery-code').textContent,'');
 await window.fire('online');
 assert.equal(calls.length,before);
 document.hidden=false;
 await document.fire('visibilitychange');
 await t.waitFor(()=>assert.equal(by('setup-panel').hidden,false));
 assert.equal(by('recovery-code').textContent,'');
 assert.equal(by('backup-ack').checked,false);
 assert.equal(calls.length,before+2);
});

test('late recovery response is ignored after connection loss',async t=>{
 const {by,control,window}=await screen(t);
 await by('create-vault').fire();
 const code=by('recovery-code').textContent;
 by('backup-ack').checked=true;
 await by('confirm-vault').fire();
 await by('lock-vault').fire();
 by('recovery-input').value=code;
 control.hold='vault';
 const pending=Promise.withResolvers();
 control.wait=pending.promise;
 const task=by('unlock-vault').fire();
 await window.fire('offline');
 pending.resolve();
 await task;
 assert.equal(by('journal-panel').hidden,true);
 assert.equal(by('unlock-panel').hidden,true);
 assert.equal(by('recovery-input').value,'');
 assert.match(by('journal-status').textContent,/offline/);
});

test('stale edits cannot recreate deleted entries or skip revisions',async t=>{
 const {a,sql,call,item}=await ownerFixture(t);
 sql.exec("UPDATE plus_subscriptions SET current_period_end='2099-01-01T00:00:00.000Z'");
 assert.equal((await call(entriesPost,a,'POST',{...item,revision:3})).status,409);
 assert.equal((await call(entriesDelete,a,'DELETE',{entryId:item.entryId,revision:1})).status,200);
 assert.equal((await call(entriesPost,a,'POST',{...item,revision:2})).status,409);
 assert.equal((await (await call(entriesGet,a)).json()).entries.length,0);
});

test('only one competing edit may advance the same revision',async t=>{
 const {a,sql,call,item}=await ownerFixture(t);
 sql.exec("UPDATE plus_subscriptions SET current_period_end='2099-01-01T00:00:00.000Z'");
 const replies=await Promise.all(['aa','bb'].map(x=>call(entriesPost,a,'POST',{...item,revision:2,ciphertext:x.repeat(40)})));
 assert.deepEqual(replies.map(r=>r.status).sort(),[200,409]);
 const row=(await (await call(entriesGet,a)).json()).entries[0];
 assert.equal(row.revision,2);
 assert.equal(row.ciphertext,['aa','bb'][replies.findIndex(r=>r.status===200)].repeat(40));
});

test('lost acknowledgement and double submit leave one entry and the next edit advances it',async t=>{
 const {by,control,calls,sql}=await screen(t);
 await by('create-vault').fire();
 by('backup-ack').checked=true;
 await by('confirm-vault').fire();
 by('entry-text').value='Only once';
 control.loseResponse=true;
 const form=by('entry-form');
 await Promise.all([form.fire('submit'),form.fire('submit')]);
 assert.equal(by('journal-status').textContent,'Private reflection saved.');
 assert.equal(calls.filter(c=>c.path==='/api/reflect/entries').length,1);
 assert.equal(form.dataset.revision,'1');
 by('entry-text').value='Edited';
 await form.fire('submit');
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_entries').get().n,1);
 assert.equal(sql.prepare('SELECT revision FROM reflect_entries').get().revision,2);
 assert.equal(by('entries').children[0].children[2].textContent,'Edited');
});

test('deletion requires the current revision and an actual owner row',async t=>{
 const {a,call,item}=await ownerFixture(t);
 const entryId=item.entryId;
 for(const revision of [undefined,0,'1',-1,1.5,2147483648]){
  assert.equal((await call(entriesDelete,a,'DELETE',{entryId,revision})).status,400);
 }
 assert.equal((await call(entriesDelete,a,'DELETE',{entryId,revision:2})).status,409);
 assert.equal((await (await call(entriesGet,a)).json()).entries.length,1);
 assert.equal((await call(entriesDelete,a,'DELETE',{revision:1,entryId})).status,200);
 assert.equal((await call(entriesDelete,a,'DELETE',{entryId,revision:1})).status,409);
});

test('lost write acknowledgement and unavailable readback never duplicate a saved draft',async t=>{
 const {by,control,calls,sql}=await screen(t);
 await by('create-vault').fire();
 by('backup-ack').checked=true;
 await by('confirm-vault').fire();
 by('entry-text').value='First version';
 control.loseResponse=true;
 control.failRead=true;
 const form=by('entry-form');
 await form.fire('submit');
 await form.fire('submit');
 assert.equal(calls.filter(c=>c.path==='/api/reflect/entries').length,1);
 control.failRead=false;
 by('entry-text').value='New draft';
 await form.fire('input');
 await form.fire('submit');
 assert.equal(form.dataset.revision,'1');
 assert.match(by('journal-status').textContent,/newer changes/i);
 assert.equal(by('entry-text').value,'New draft');
 await form.fire('submit');
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_entries').get().n,1);
 assert.equal(form.dataset.revision,'2');
});

async function libraryFixture(t){
 const view=await screen(t);
 const {by,window}=view;
 window.confirm=()=>true;
 await by('create-vault').fire();
 by('backup-ack').checked=true;
 await by('confirm-vault').fire();
 async function write(title,text,date,kind="free"){
  await by('new-entry').fire();
  by('entry-title').value=title;
  by("entry-kind").value=kind;
  by('entry-text').value=text;
  by('entry-date').value=date;
  await by('entry-form').fire('input');
  await by('entry-form').fire('submit');
  assert.equal(by('entry-form').dataset.revision,'1');
 }
 return {...view,write};
}

test('new reflection keeps earlier entries, protects drafts and clears private search on lock',async t=>{
 const {by,window,write,sql,calls}=await libraryFixture(t);
 await write('Spring','Garden','2026-09-01');
 await write('Autumn','Sunset','2026-03-01');
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_entries').get().n,2);
 assert.equal(by('entries').children[0].children[1].textContent,'Spring');
 by('entry-text').value='Draft';
 await by('entry-form').fire('input');
 window.confirm=()=>false;
 await by('new-entry').fire();
 await by('entries').children[0].children[4].fire();
 assert.equal(by('entry-text').value,'Draft');
 window.confirm=()=>true;
 await by('entries').children[0].children[4].fire();
 assert.equal(by('entry-text').value,'Garden');
 const count=calls.length;
 await by('select-visible').fire();
 by('library-search').value='suNSet';
 await by('library-search').fire('input');
 assert.equal(by('entries').children.length,1);
 assert.equal(by('print-journal').disabled,true);
 assert.equal(calls.length,count);
 await by('lock-vault').fire();
 assert.equal(by('library-search').value,'');
 assert.equal(by('library-count').textContent,'');
 assert.equal(by('entries').children.length,0);
});

test('calendar ranges include both boundary dates and exclude tomorrow',async t=>{
 const {by,write}=await libraryFixture(t);
 const now=new Date();
 const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const relative=n=>day(new Date(now.getFullYear(),now.getMonth(),now.getDate()+n));
 const dates=[-7,-6,0,1].map(relative);
 dates.push(day(new Date(now.getFullYear(),now.getMonth()-1,1)),day(new Date(now.getFullYear(),now.getMonth(),0)));
 for(const date of new Set(dates))await write(date,'Test',date);
 for(const [period,start,end] of [['week',relative(-6),relative(0)],['previous',dates[4],dates[5]],['month',day(new Date(now.getFullYear(),now.getMonth(),1)),relative(0)]]){
  by('library-period').value=period;
  await by('library-period').fire('change');
  const actual=by('entries').children.map(article=>article.children[0].dateTime);
  assert.deepEqual(actual,[...new Set(dates)].filter(d=>d>=start&&d<=end).sort().reverse());
 }
});

test('report includes only selected saved text, clears afterwards and rejects remote deletion',async t=>{
 const {by,window,write,sql}=await libraryFixture(t);
 await write('First','Excluded','2026-02-02');
 await write('Second','<b>Literal</b>','2026-03-02');
 const box=by('entries').children[0].children[3].children[0];
 box.checked=true;
 await box.fire('change');
 const outputs=[];
 window.print=()=>outputs.push(by('print-report').children.map(node=>node.textContent).join(' '));
 await by('print-journal').fire();
 assert.equal(outputs.length,0);
 assert.equal(by('journal-shell').hidden,true);
 await by('confirm-print').fire();
 assert.equal(by('journal-shell').hidden,false);
 assert.equal(outputs.length,1);
 assert.match(outputs[0],/<b>Literal<\/b>/);
 assert.doesNotMatch(outputs[0],/Excluded/);
 assert.equal(by('print-report').children.length,0);
 await by('print-journal').fire();
 sql.exec('DELETE FROM reflect_entries');
 await by('confirm-print').fire();
 assert.equal(outputs.length,1);
 assert.match(by('journal-status').textContent,/selection changed/);
 assert.equal(by('print-journal').disabled,true);
});

test('preview orders entries by date, preserves drafts on return and clears private text on lock',async t=>{
 const {by,write,window}=await libraryFixture(t);
 await write('Older','First words','2026-01-01');
 await write('Newer','Second words','2026-02-01');
 by('entry-text').value='Unsaved draft';
 await by('entry-form').fire('input');
 await by('select-visible').fire();
 await by('print-journal').fire();
 const content=by('print-report').children.map(n=>n.textContent).join(' ');
 assert.match(content,/2 reflections.*First words.*Second words/);
 assert.doesNotMatch(content,/Unsaved draft/);
 window.confirm=()=>false;
 await by('confirm-print').fire();
 assert.equal(by('report-preview').hidden,false);
 await by('back-library').fire();
 assert.equal(by('entry-text').value,'Unsaved draft');
 assert.equal(by('print-report').children.length,0);
 await by('print-journal').fire();
 await by('lock-preview').fire();
 assert.equal(by('report-preview').hidden,true);
 assert.equal(by('journal-shell').hidden,false);
 assert.equal(by('print-report').children.length,0);
 assert.equal(by('entry-text').value,'');
});

test('weekly review excludes older words and starts a separate unsaved reflection',async t=>{
 const {by,write,sql}=await libraryFixture(t);
 await write('Past','Not this week','2000-01-01');
 await write('Today','Keep me','');
 await by('review-week').fire();
 assert.match(by('review-position').textContent,/1 of 1/);
 assert.doesNotMatch(by('print-report').children.map(n=>n.textContent).join(' '),/Not this week/);
 by('review-prompt').value='What stayed with me this week?';
 await by('write-review').fire();
 assert.equal(by('entry-form').dataset.entryId,undefined);
 assert.equal(by('entry-kind').value,'weekly');
 assert.equal(by('entry-title').value,by('review-prompt').value);
 assert.equal(by('entry-text').value,'');
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_entries').get().n,2);
 by('entry-text').value='My weekly thoughts';
 await by('entry-form').fire('submit');
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_entries').get().n,3);
});

test('listening requires consent and a local voice, stops on navigation and ignores late callbacks',async t=>{
 const {by,window,write,calls}=await libraryFixture(t);
 const remote={lang:'en-US',voiceURI:'remote',localService:false};
 const local={lang:'en-ZA',voiceURI:'local',localService:true};
 const voices=[remote],spoken=[];
 let cancelled=0;
 window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
 window.speechSynthesis={getVoices:()=>voices,speak:part=>spoken.push(part),cancel:()=>cancelled++};
 await write('Earlier','Test words '.repeat(40),'2026-01-01');
 await write('Later','Second entry','2026-01-02');
 await by('select-visible').fire();
 await by('print-journal').fire();
 const count=calls.length;
 await by('read-entry').fire();
 assert.equal(spoken.length,0);
 voices.push(local);
 window.confirm=()=>false;
 await by('read-entry').fire();
 assert.equal(spoken.length,0);
 window.confirm=()=>true;
 await by('read-entry').fire();
 assert.equal(spoken[0].voice,local);
 assert.match(spoken[0].text,/Test words/);
 await by('later-entry').fire();
 spoken[0].onend();
 assert.equal(spoken.length,1);
 assert.equal(cancelled,1);
 await by('read-entry').fire();
 assert.equal(spoken[1].text,'Second entry');
 await by('stop-reading').fire();
 assert.equal(cancelled,2);
 await by('earlier-entry').fire();
 await by('read-entry').fire();
 await by('lock-preview').fire();
 spoken[2].onend();
 assert.equal(cancelled,3);
 assert.equal(spoken.length,3);
 assert.equal(calls.length,count);
 assert.equal(by('voice-status').textContent,'');
 assert.equal(by('print-report').children.length,0);
});

test('custom dates and reflection types narrow selected reports without sending search terms',async t=>{
 const {by,write,calls}=await libraryFixture(t);
 await write('Leap','One','2024-02-29','gratitude');
 await write('Leap','Two','2024-02-29','memory');
 await write('Leap','Three','2024-03-01','gratitude');
 const before=calls.length;
 by('library-period').value='custom';
 await by('library-period').fire('change');
 assert.equal(by('select-visible').disabled,true);
 by('library-from').value='2024-02-29';
 by('library-to').value='2024-02-28';
 await by('library-to').fire('input');
 assert.match(by('library-count').textContent,/end date/);
 by('library-to').value='2024-02-29';
 await by('library-to').fire('input');
 assert.equal(by('entries').children.length,2);
 await by('select-visible').fire();
 by('library-kind').value='gratitude';
 await by('library-kind').fire('change');
 assert.equal(by('print-journal').disabled,true);
 assert.equal(by('entries').children.length,1);
 assert.match(by('entries').children[0].children[0].textContent,/Gratitude/);
 assert.equal(calls.length,before);
 await by('select-visible').fire();
 await by('print-journal').fire();
 const report=by('print-report').children.map(n=>n.textContent).join(' ');
 assert.match(report,/1 day · Gratitude \(1\)/);
 assert.doesNotMatch(report,/Two|Three|Meaningful memory/);
 await by('lock-preview').fire();
 assert.equal(by('library-kind').value,'all');
 assert.equal(by('library-from').value,'');
 assert.equal(by('library-to').value,'');
});

test('monthly review refreshes an empty tab before selecting and never overwrites originals',async t=>{
 const {by,write,sql}=await libraryFixture(t);
 await write('Today','First','','memory');
 await write('Today','Second','','gratitude');
 sql.exec('CREATE TEMP TABLE held AS SELECT * FROM reflect_entries; DELETE FROM reflect_entries');
 await by('review-month').fire();
 assert.equal(by('entries').children.length,1);
 assert.match(by('journal-status').textContent,/No entries/);
 sql.exec('INSERT INTO reflect_entries SELECT * FROM held');
 await by('review-month').fire();
 const report=by('print-report').children.map(n=>n.textContent).join(' ');
 assert.match(report,/2 reflections/);
 assert.match(report,/1 day ·/);
 assert.match(report,/Meaningful memory \(1\)/);
 assert.match(report,/Gratitude \(1\)/);
 assert.equal(by('monthly-prompt').hidden,false);
 by('monthly-prompt').value='What changed for me this month?';
 await by('write-review').fire();
 assert.equal(by('entry-kind').value,'monthly');
 assert.equal(by('entry-title').value,'What changed for me this month?');
 assert.equal(by('entry-form').dataset.entryId,undefined);
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_entries').get().n,2);
});

test('selected exports require consent, keep chronological order and omit private metadata',async t=>{
 const {by,write,window,document}=await libraryFixture(t);
 await write('Omitted','Never export','2026-01-01');
 await write('First','Café 🌿\nSecond line','2026-01-02','memory');
 await write('Last','Final words','2026-01-03');
 for(const row of by('entries').children.slice(0,2)){
  const box=row.children[3].children[0];
  box.checked=true;await box.fire('change');
 }
 by('entry-text').value='Unsaved words';
 await by('print-journal').fire();
 const files=[],original=document.createElement;
 document.createElement=tag=>tag==='a'?{click(){files.push({name:this.download,body:fetch(this.href).then(r=>r.text())});}}:original(tag);
 window.confirm=()=>false;
 by('selected-format').value='txt';
 await by('download-selected').fire();
 assert.equal(files.length,0);
 window.confirm=message=>{assert.match(message,/2 selected entries.*unencrypted/);return true;};
 for(const format of ['txt','json']){
  by('selected-format').value=format;
  await by('download-selected').fire();
  const file=files.at(-1),text=await file.body;
  assert.equal(file.name,'kindelora-reflect-selection.'+format);
  assert.doesNotMatch(text,/Omitted|Never export|Unsaved words|entryId|revision|ciphertext|wrappedKey/);
  assert.ok(text.indexOf('First')<text.indexOf('Last'));
  if(format==='txt')assert.match(text,/Café 🌿\nSecond line/);
  else{
   const parsed=JSON.parse(text);
   assert.deepEqual(parsed.entries.map(e=>e.title),['First','Last']);
   assert.deepEqual(Object.keys(parsed.entries[0]),['date','title','kind','text']);
  }
 }
 assert.equal(files.length,2);
 await by('back-library').fire();
 assert.equal(by('selected-status').textContent,'');
 assert.equal(by('selected-format').value,'txt');
 assert.equal(by('entry-text').value,'Unsaved words');
});

test('removed selections and a lock during a pending read cancel downloads',async t=>{
 const {by,write,sql,control,document}=await libraryFixture(t);
 let clicks=0;
 const original=document.createElement;
 document.createElement=tag=>tag==='a'?{click(){clicks++;}}:original(tag);
 await write('First','Private','2026-04-01');
 await by('select-visible').fire();
 await by('print-journal').fire();
 by('selected-format').value='json';
 sql.exec('DELETE FROM reflect_entries');
 await by('download-selected').fire();
 assert.match(by('journal-status').textContent,/selection changed/);
 assert.equal(clicks,0);
 await write('Second','Private','2026-04-02');
 await by('select-visible').fire();
 await by('print-journal').fire();
 control.hold='entries';
 let release;
 control.wait=new Promise(resolve=>{release=resolve;});
 const pending=by('download-selected').fire();
 await by('lock-preview').fire();
 release();await pending;
 assert.equal(clicks,0);
 assert.equal(by('print-report').children.length,0);
 assert.equal(by('selected-status').textContent,'');
});

test('whole journal deletion rejects missing, cross-owner and superseded confirmations',async t=>{
 const {a,b,call,sql}=await ownerFixture(t);
 const approval=await deletionHeaders(call,a);
 assert.equal((await call(vaultDelete,a,'DELETE')).status,428);
 assert.equal((await call(vaultDelete,b,'DELETE',undefined,approval)).status,409);
 sql.prepare('UPDATE reflect_vaults SET salt=? WHERE member_id=?').run('bb'.repeat(32),'reflect-member-a');
 assert.equal((await call(vaultDelete,a,'DELETE',undefined,approval)).status,409);
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_entries').get().n,2);
});

test('a write after confirmation validation but before the batch blocks both deletes',async t=>{
 const {a,call,sql}=await ownerFixture(t);
 const approval=await deletionHeaders(call,a),batch=a.env.DB.batch;
 a.env.DB.batch=async statements=>{
  sql.exec("UPDATE reflect_entries SET revision=revision+1 WHERE member_id='reflect-member-a'");
  return batch(statements);
 };
 assert.equal((await call(vaultDelete,a,'DELETE',undefined,approval)).status,409);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_entries').get().n,2);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_vaults').get().n,2);
});

test('journal deletion shows count, clears cancelled intent and requires a fresh review after edits',async t=>{
 const {by,write,sql,calls}=await libraryFixture(t);
 await write('Private','Keep until confirmed','2026-01-01');
 await by('lock-vault').fire();
 await by('delete-vault').fire();
 assert.match(by('delete-count').textContent,/1 saved entry/);
 by('delete-phrase').value='DELETE';
 await by('delete-phrase').fire('input');
 await by('cancel-delete').fire();
 assert.equal(by('delete-phrase').value,'');
 await by('confirm-delete').fire();
 assert.equal(calls.filter(c=>c.method==='DELETE').length,0);
 for(const stale of [true,false]){
  await by('delete-vault').fire();
  assert.equal(by('confirm-delete').disabled,true);
  by('delete-phrase').value='DELETE';
  await by('delete-phrase').fire('input');
  if(stale)sql.exec('UPDATE reflect_entries SET revision=revision+1');
  await by('confirm-delete').fire();
  if(stale)assert.match(by('journal-status').textContent,/journal changed/);
  assert.equal(sql.prepare('SELECT count(*) n FROM reflect_entries').get().n,stale?1:0);
 }
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_vaults').get().n,0);
});

test('a tab holding the previous vault cannot insert into a replacement journal',async t=>{
 const {a,sql,call,item,vault}=await ownerFixture(t);
 const prior=(await (await call(vaultGet,a)).json()).vaultId;
 sql.exec("UPDATE plus_subscriptions SET status='active',current_period_end='2099-01-01T00:00:00.000Z'");
 assert.equal((await call(vaultDelete,a,'DELETE',undefined,await deletionHeaders(call,a))).status,200);
 const replaced=await call(vaultPut,a,'PUT',{...vault,salt:'aa'.repeat(32)});
 const next=(await replaced.json()).vaultId;
 assert.notEqual(prior,next);
 const stale={'x-reflect-vault':prior};
 assert.equal((await call(entriesPost,a,'POST',item,stale)).status,409);
 assert.equal(sql.prepare("SELECT count(*) n FROM reflect_entries WHERE member_id='reflect-member-a'").get().n,0);
 assert.equal((await call(entriesPost,a,'POST',item,{'x-reflect-vault':next})).status,200);
 assert.equal((await call(entriesPost,a,'POST',{...item,revision:2},stale)).status,409);
 assert.equal((await call(entriesDelete,a,'DELETE',{entryId:item.entryId,revision:1},stale)).status,409);
 assert.equal((await call(entriesGet,a,'GET',undefined,stale)).status,409);
});

test('missing or swapped vault identifiers cannot access existing entry data',async t=>{
 const {a,b,sql,call,item}=await ownerFixture(t);
 sql.exec("UPDATE plus_subscriptions SET status='active',current_period_end='2099-01-01T00:00:00.000Z'");
 for(const [id,status] of [['',428],['malformed',428],[b.vaultId,409]]){
  const h={'x-reflect-vault':id};
  assert.equal((await call(entriesGet,a,'GET',undefined,h)).status,status);
  assert.equal((await call(entriesPost,a,'POST',{...item,revision:2},h)).status,status);
  assert.equal((await call(entriesDelete,a,'DELETE',{entryId:item.entryId,revision:1},h)).status,status);
 }
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_entries WHERE revision=1').get().n,2);
});

test('database conditions prevent a vault swap between validation and insert, edit or delete',async t=>{
 const {a,sql,call,item}=await ownerFixture(t);
 sql.exec("UPDATE plus_subscriptions SET status='active',current_period_end='2099-01-01T00:00:00.000Z'");
 const db=a.env.DB,prepare=db.prepare.bind(db);
 let swaps=0;
 db.prepare=q=>{
  if(/^(INSERT INTO|UPDATE|DELETE FROM) reflect_entries/.test(q)){
   swaps++;
   sql.prepare("UPDATE reflect_vaults SET salt=? WHERE member_id='reflect-member-a'").run('ab'.repeat(32));
  }
  return prepare(q);
 };
 for(const [fn,method,body] of [[entriesPost,'POST',{...item,entryId:'reflect-'+'8'.repeat(32)}],
  [entriesPost,'POST',{...item,revision:2}],[entriesDelete,'DELETE',{entryId:item.entryId,revision:1}]]){
  sql.prepare("UPDATE reflect_vaults SET salt=? WHERE member_id='reflect-member-a'").run('cd'.repeat(32));
  assert.equal((await call(fn,a,method,body)).status,409);
 }
 assert.equal(swaps,3);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_entries WHERE revision=1').get().n,2);
});

test('a replaced vault locks a stale preview and cancels export without a retry write',async t=>{
 const {by,write,sql,calls}=await libraryFixture(t);
 await write('Saved','Words','2026-01-01');
 await by('select-visible').fire();
 await by('print-journal').fire();
 sql.prepare('UPDATE reflect_vaults SET salt=?').run('ff'.repeat(32));
 by('selected-format').value='json';
 await by('download-selected').fire();
 assert.equal(by('journal-panel').hidden,true);
 assert.equal(by('report-preview').hidden,true);
 assert.equal(by('print-report').children.length,0);
 assert.equal(by('retry-access').hidden,false);
 assert.match(by('journal-status').textContent,/account changed/);
 assert.equal(calls.filter(c=>c.path==='/api/reflect/entries').length,1);
});

test('one unreadable record does not lock out an owner with a valid recovery code',async t=>{
 const {by,sql,calls}=await screen(t);
 await by('create-vault').fire();
 const code=by('recovery-code').textContent;
 by('backup-ack').checked=true;
 await by('confirm-vault').fire();
 by('entry-text').value='Still readable';
 await by('entry-form').fire('submit');
 await by('lock-vault').fire();
 sql.prepare('INSERT INTO reflect_entries(member_id,entry_id,revision,iv,ciphertext) SELECT member_id,?,1,?,? FROM reflect_vaults').run('reflect-'+'3'.repeat(32),'12'.repeat(12),'34'.repeat(40));
 const before=calls.length;
 by('recovery-input').value=code;
 await by('unlock-vault').fire();
 assert.equal(by('journal-panel').hidden,false);
 assert.equal(by('entries').children.length,1);
 assert.equal(by('entries').children[0].children[2].textContent,'Still readable');
 assert.match(by('unreadable-count').textContent,/1 entry/);
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_entries').get().n,2);
 assert.ok(calls.slice(before).every(c=>c.path==='/api/reflect/read'));
 await by('lock-vault').fire();
 assert.equal(by('unreadable-count').textContent,'');
 assert.equal(by('library-warning').hidden,true);
});

test('an incomplete library blocks full export and retry keeps the draft and stored data intact',async t=>{
 const {by,write,sql,document,control}=await libraryFixture(t);
 await write('Title','Original','2026-01-01');
 const original=sql.prepare('SELECT ciphertext FROM reflect_entries').get().ciphertext;
 by('entry-text').value='Unsaved draft';
 await by('entry-form').fire('input');
 let clicks=0;
 const create=document.createElement;
 document.createElement=tag=>tag==='a'?{click(){clicks++;}}:create(tag);
 sql.prepare('UPDATE reflect_entries SET ciphertext=?').run('invalid');
 await by('export-journal').fire();
 assert.equal(clicks,0);
 assert.equal(by('export-journal').disabled,true);
 assert.equal(by('select-visible').disabled,true);
 assert.match(by('entries').children[0].textContent,/No entries could/);
 assert.match(by('unreadable-count').textContent,/0 readable/);
 await by('entry-form').fire('submit');
 assert.match(by('journal-status').textContent,/could not be reopened/);
 control.failRead=true;
 await by('retry-library').fire();
 assert.match(by('journal-status').textContent,/connection/);
 assert.equal(by('library-warning').hidden,false);
 assert.equal(sql.prepare('SELECT ciphertext FROM reflect_entries').get().ciphertext,'invalid');
 control.failRead=false;
 sql.prepare('UPDATE reflect_entries SET ciphertext=?').run(original);
 await by('retry-library').fire();
 assert.equal(by('entry-text').value,'Unsaved draft');
 assert.equal(by('library-warning').hidden,true);
 assert.equal(by('export-journal').disabled,false);
 assert.equal(by('entries').children[0].children[2].textContent,'Original');
});

test('a selected entry becoming unreadable cancels the report rather than silently reducing it',async t=>{
 const {by,write,sql,window}=await libraryFixture(t);
 await write('One','First','2026-03-01');
 const id=by('entry-form').dataset.entryId;
 await write('Two','Second','2026-03-02');
 await by('select-visible').fire();
 await by('print-journal').fire();
 let printed=false;
 window.print=()=>{printed=true;};
 sql.prepare('UPDATE reflect_entries SET ciphertext=? WHERE entry_id=?').run('ab'.repeat(40),id);
 await by('confirm-print').fire();
 assert.equal(printed,false);
 assert.equal(by('report-preview').hidden,true);
 assert.equal(by('print-report').children.length,0);
 assert.equal(by('entries').children.length,1);
 assert.match(by('journal-status').textContent,/selection changed/);
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_entries').get().n,2);
});

test('lost setup response is confirmed with one owner read and no repeated creation',async t=>{
 const {by,control,calls,sql}=await screen(t);
 await by('create-vault').fire();
 const code=by('recovery-code').textContent;
 by('backup-ack').checked=true;
 control.lostSetup=true;
 await Promise.all([by('confirm-vault').fire(),by('confirm-vault').fire()]);
 assert.equal(by('journal-panel').hidden,false);
 assert.equal(calls.filter(c=>c.method==='PUT').length,1);
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_vaults').get().n,1);
 assert.ok(!JSON.stringify(calls).includes(code));
 await by('lock-vault').fire();
 by('recovery-input').value=code;
 await by('unlock-vault').fire();
 assert.equal(by('journal-panel').hidden,false);
});

test('connection trouble after successful unlock does not blame the recovery code',async t=>{
 const {by,control}=await screen(t);
 await by('create-vault').fire();
 const code=by('recovery-code').textContent;
 by('backup-ack').checked=true;
 await by('confirm-vault').fire();
 await by('lock-vault').fire();
 control.failRead=true;
 by('recovery-input').value=code;
 await by('unlock-vault').fire();
 assert.equal(by('journal-panel').hidden,true);
 assert.match(by('journal-status').textContent,/entries could not be loaded/i);
 assert.equal(by('recovery-input').value,'');
});

test('saved copy checks stay local, reject mismatches and clear on hide',async t=>{
 const {by,document,calls}=await screen(t);
 await by('create-vault').fire();
 const code=by('recovery-code').textContent,before=calls.length;
 by('backup-copy').value=code+' unrelated text';
 by('backup-ack').checked=true;
 await by('confirm-vault').fire();
 assert.equal(by('backup-ack').checked,false);
 assert.equal(by('backup-copy').value,'');
 assert.match(by('backup-result').textContent,/does not match/);
 by('backup-copy').value=code.toUpperCase().match(/.{4}/g).join('-');
 await by('check-backup').fire();
 assert.match(by('backup-result').textContent,/copy matches/);
 assert.equal(by('backup-copy').value,'');
 by('backup-copy').value=code;
 document.hidden=true;
 await document.fire('visibilitychange');
 assert.equal(by('backup-copy').value,'');
 assert.equal(by('backup-result').textContent,'');
 assert.equal(calls.length,before);
});

test('lost setup and readback leave access retryable without generating another vault',async t=>{
 const {by,control,calls,sql}=await screen(t);
 await by('create-vault').fire();
 const code=by('recovery-code').textContent;
 by('backup-ack').checked=true;
 control.lostSetup=control.failVault=true;
 await by('confirm-vault').fire();
 assert.equal(by('journal-panel').hidden,true);
 assert.equal(by('retry-access').hidden,false);
 assert.equal(by('recovery-code').textContent,'');
 control.failVault=false;
 await by('retry-access').fire();
 await t.waitFor(()=>assert.equal(by('unlock-panel').hidden,false));
 by('recovery-input').value='KINDELORA REFLECT recovery code\r\n\r\n'+code+'\r\n\r\nKeep this private. KINDELORA cannot recover this code.';
 await by('unlock-vault').fire();
 assert.equal(by('journal-panel').hidden,false);
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_vaults').get().n,1);
 assert.equal(calls.filter(c=>c.method==='PUT').length,1);
 assert.ok(!JSON.stringify(calls).includes(code));
});

test('a different saved envelope never opens as a confirmed setup',async t=>{
 const {by,control,sql,calls}=await screen(t);
 await by('create-vault').fire();
 by('backup-ack').checked=true;
 control.replaceSetup=true;
 await by('confirm-vault').fire();
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_vaults').get().n,1);
 assert.equal(calls.filter(c=>c.method==='PUT').length,1);
 assert.equal(by('journal-panel').hidden,true);
 assert.equal(by('retry-access').hidden,false);
});

test('large multilingual drafts warn before saving and remain intact without a write',async t=>{
 const {by,calls}=await libraryFixture(t);
 const text='界'.repeat(11000);
 by('entry-text').value=text;
 const before=calls.length;
 await by('entry-form').fire('input');
 assert.match(by('writing-limit').textContent,/too long/i);
 assert.equal(by('save-entry').disabled,true);
 await by('entry-form').fire('submit');
 assert.equal(by('entry-text').value,text);
 assert.equal(calls.length,before);
 by('entry-text').value='界'.repeat(9000);
 await by('entry-form').fire('input');
 assert.equal(by('save-entry').disabled,false);
 await by('entry-form').fire('submit');
 assert.equal(by('entry-form').dataset.revision,'1');
});

test('all seven prompt groups are local, optional and never overwrite draft text',async t=>{
 const {by,window,calls}=await libraryFixture(t);
 const before=calls.length,questions=new Set();
 by('entry-text').value='My own words';
 by('entry-title').value='My own title';
 for(const kind of ['free','gratitude','small-victory','memory','future','weekly','monthly']){
  by('entry-kind').value=kind;
  await by('entry-kind').fire('change');
  assert.equal(by('prompt-card').hidden,true);
  for(let i=0;i<3;i++){
   await by('suggest-prompt').fire();
   const question=by('writing-prompt').textContent;
   assert.ok(question.length<=120&&question.endsWith('?'));
   questions.add(question);
  }
 }
 assert.equal(questions.size,21);
 window.confirm=()=>false;
 await by('use-prompt').fire();
 assert.equal(by('entry-title').value,'My own title');
 window.confirm=()=>true;
 const chosen=by('writing-prompt').textContent;
 await by('use-prompt').fire();
 assert.equal(by('entry-title').value,chosen);
 assert.equal(by('entry-text').value,'My own words');
 assert.equal(calls.length,before);
 await by('writing-focus').fire();
 assert.equal(by('journal-shell').dataset.focus,'on');
 await by('suggest-prompt').fire();
 await by('lock-vault').fire();
 assert.equal(by('journal-shell').dataset.focus,'off');
 assert.equal(by('writing-prompt').textContent,'');
 assert.equal(by('writing-count').textContent,'');
 assert.equal(by('entry-text').value,'');
});

test('exact entry budget includes metadata, UTF-8, JSON escaping and authentication tag',async t=>{
 const {by,sql}=await libraryFixture(t);
 const title='🌿 "Hello"',date='2026-12-20',kind='free';
 by('entry-title').value=title;by('entry-date').value=date;
 const overhead=Buffer.byteLength(JSON.stringify({title,date,kind,text:''}));
 const space=30001-overhead;
 const exact='界'.repeat(Math.floor(space/3))+'x'.repeat(space%3);
 by('entry-text').value=exact+'x';
 await by('entry-form').fire('input');
 assert.equal(by('save-entry').disabled,true);
 by('entry-text').value=exact;
 await by('entry-form').fire('input');
 assert.equal(by('save-entry').disabled,false);
 await by('entry-form').fire('submit');
 assert.equal(sql.prepare('SELECT length(ciphertext) n FROM reflect_entries').get().n,60034);
 by('entry-text').value='a'.repeat(20001);
 await by('entry-form').fire('input');
 assert.equal(by('save-entry').disabled,true);
 assert.equal(by('entry-text').value.length,20001);
});

test('preview requires a pinned deployment, synthetic DB permit and an ordinary session on each route',async t=>{
 const {sql,envFor}=fixture();t.after(()=>sql.close());
 const {env,cookie}=await envFor('reflect-member-a');
 const host='https://1234abcd.kindelora.pages.dev';
 const call=(method,handler,url=host,from=url,session=cookie)=>handler({env,request:new Request(url+'/api/reflect/'+(handler===privateRead?'read':'vault'),{method,headers:{origin:from,cookie:session,'x-reflect-read':'vault'}})});
 const endpoints=[['GET',vaultGet],['PUT',vaultPut],['DELETE',vaultDelete],['GET',entriesGet],['POST',entriesPost],['DELETE',entriesDelete],['POST',privateRead]];
 const denied=async()=>{for(const args of endpoints)assert.equal((await call(...args)).status,403)};
 await denied();
 env.REFLECT_PREVIEW_MODE='synthetic-only';
 await denied();
 delete env.PAYFAST_SANDBOX_DB;
 await denied();
 sql.exec(readFileSync(new URL('../ops/reflect-preview-permit.sql',import.meta.url),'utf8'));
 const now=Date.now();
 const permit=(url,start=now,end=now+600000)=>sql.prepare('INSERT OR REPLACE INTO reflect_preview_permit VALUES(1,?,?,?)').run(url,start,end);
 await denied();
 permit(host,now-60000,now-1);await denied();
 permit(host,now+60000);await denied();
 permit('https://aaaaaaaa.kindelora.pages.dev');await denied();
 permit(host);
 env.REPORT_INTAKE_DB={};await denied();delete env.REPORT_INTAKE_DB;
 env.PAYFAST_SANDBOX_DB={};await denied();delete env.PAYFAST_SANDBOX_DB;
 delete env.REFLECT_PREVIEW_MODE;await denied();
 for(const bad of ['https://main.kindelora.pages.dev','https://1234abcd.kindelora.pages.dev.invalid','http://1234abcd.kindelora.pages.dev','https://1234abcd.kindelora.pages.dev:8080']){
  env.REFLECT_PREVIEW_MODE='synthetic-only';permit(bad);
  assert.equal((await call('POST',privateRead,bad)).status,403);
 }
 env.REFLECT_PREVIEW_MODE='synthetic-only';permit(host);
 assert.equal((await call('POST',privateRead,host,origin)).status,403);
 assert.equal((await call('POST',privateRead,origin,host)).status,403);
 assert.equal((await call('POST',privateRead,host,host,'')).status,401);
 assert.equal((await call('POST',privateRead)).status,401);
 enrollPreview(sql,'reflect-member-a');
 assert.equal((await call('POST',privateRead)).status,200);
 const request=new Request(host+'/api/reflect/vault',{method:'PUT',headers:{origin:host,cookie,'content-type':'application/json'},body:JSON.stringify({wrappedKey:'ab'.repeat(48),salt:'cd'.repeat(32),iv:'ef'.repeat(12),kdfIterations:250000})});
 assert.equal((await vaultPut({request,env})).status,200);
 sql.exec('DELETE FROM reflect_preview_permit');
 await denied();
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_vaults').get().n,1);
 assert.equal((await call('POST',privateRead,origin)).status,200);
});

function enrollPreview(sql,id){
 sql.prepare('INSERT INTO reflect_preview_accounts SELECT ?,origin,issued_ms,expires_ms FROM reflect_preview_permit WHERE singleton=1').run(id);
}

test('preview roster is bound to the verified member, synthetic address and exact permit window',async t=>{
 const {sql,envFor}=fixture();t.after(()=>sql.close());
 const a=await envFor('reflect-member-a'),b=await envFor('reflect-member-b');
 const host='https://1234abcd.kindelora.pages.dev';
 const env={...a.env,REFLECT_PREVIEW_MODE:'synthetic-only'};
 delete env.PAYFAST_SANDBOX_DB;
 const ddl=readFileSync(new URL('../ops/reflect-preview-permit.sql',import.meta.url),'utf8');
 sql.exec(ddl);
 const now=Date.now();
 const issue=start=>sql.prepare('INSERT INTO reflect_preview_permit VALUES(1,?,?,?)').run(host,start,start+600000);
 issue(now-100);
 const read=async(cookie,extra={})=>privateRead({env,request:new Request(host+'/api/reflect/read',{method:'POST',headers:{origin:host,cookie,'x-reflect-read':'vault',...extra}})});
 enrollPreview(sql,'reflect-member-a');
 sql.exec(ddl);
 assert.equal((await read(a.cookie)).status,200);
 assert.equal((await read(b.cookie,{'x-member-id':'reflect-member-a'})).status,401);
 assert.equal((await read(a.cookie+'; '+b.cookie)).status,401);
 const address=mail=>sql.prepare("UPDATE members SET email_normalized=? WHERE id='reflect-member-a'").run(mail);
 for(const mail of ['different@example.invalid','reflect-member-a@example.org','reflect-member-a@example.invalid.example.org']){
  address(mail);assert.equal((await read(a.cookie)).status,401);
 }
 address('reflect-member-a@example.invalid');
 assert.throws(()=>sql.exec('UPDATE reflect_preview_permit SET expires_ms=expires_ms+1'));
 sql.exec('DELETE FROM reflect_preview_permit');
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_preview_accounts').get().n,0);
 issue(now);
 assert.equal((await read(a.cookie)).status,401);
 enrollPreview(sql,'reflect-member-a');
 assert.equal((await read(a.cookie)).status,200);
 sql.exec("UPDATE members SET disabled_at='disabled' WHERE id='reflect-member-a'");
 assert.equal((await read(a.cookie)).status,401);
 sql.exec("DELETE FROM members WHERE id='reflect-member-a'");
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_preview_accounts').get().n,0);
 sql.exec('DROP TABLE reflect_preview_accounts');
 assert.equal((await read(b.cookie)).status,401);
});

test('preview readiness returns aggregate counts only and detects unrelated addresses and orphan entries',async t=>{
 const {sql,envFor}=fixture();t.after(()=>sql.close());
 await envFor('reflect-member-a');
 await envFor('reflect-member-b');
 sql.exec(readFileSync(new URL('../ops/reflect-preview-permit.sql',import.meta.url),'utf8'));
 const check=sql.prepare(readFileSync(new URL('../ops/reflect-preview-check.sql',import.meta.url),'utf8'));
 const baseline={active_windows:0,enrolled:0,eligible_accounts:0,unexpected_addresses:0,orphan_vaults:0,orphan_entries:0};
 assert.deepEqual({...check.get()},baseline);
 const now=Date.now();
 sql.prepare('INSERT INTO reflect_preview_permit VALUES(1,?,?,?)').run('https://1234abcd.kindelora.pages.dev',now-2000,now+60000);
 enrollPreview(sql,'reflect-member-a');
 const ready={...baseline,active_windows:1,enrolled:1,eligible_accounts:1};
 assert.deepEqual({...check.get()},ready);
 sql.exec("UPDATE members SET email_normalized='changed@example.org' WHERE id='reflect-member-a'");
 sql.exec("INSERT INTO reflect_entries(member_id,entry_id,revision,iv,ciphertext) VALUES('reflect-member-b','fixture',1,'iv','opaque')");
 assert.deepEqual({...check.get()},{...ready,eligible_accounts:0,unexpected_addresses:1,orphan_entries:1});
 sql.exec('DELETE FROM reflect_preview_permit');
 assert.deepEqual({...check.get()},{...baseline,unexpected_addresses:1,orphan_entries:1});
});

test('freezing clears an open draft and waits for fresh membership before resuming',async t=>{
 const {by,document,write,sql,calls}=await libraryFixture(t);
 await write('Saved','Synthetic','2026-12-19');
 by('entry-text').value='Unsaved';
 by('library-search').value='Private';
 const count=calls.length;
 document.hidden=true;
 await document.fire('freeze');
 assert.equal(by('entry-text').value,'');
 assert.equal(by('library-search').value,'');
 assert.equal(by('entries').children.length,0);
 assert.equal(by('journal-panel').hidden,true);
 assert.equal(by('unlock-panel').hidden,true);
 await document.fire('resume');
 assert.equal(calls.length,count);
 sql.exec('DELETE FROM member_sessions');
 document.hidden=false;
 await document.fire('visibilitychange');
 await t.waitFor(()=>assert.match(by('journal-status').textContent,/Sign in/));
 assert.equal(by('journal-panel').hidden,true);
 assert.equal(by('unlock-panel').hidden,true);
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_entries').get().n,1);
});

test('a paused setup discards both recovery copies and requires explicit fresh setup',async t=>{
 const {by,document,sql}=await screen(t);
 await by('create-vault').fire();
 by('backup-copy').value=by('recovery-code').textContent;
 await document.fire('freeze');
 assert.equal(by('recovery-code').textContent,'');
 assert.equal(by('backup-copy').value,'');
 assert.equal(by('confirm-vault').disabled,true);
 await document.fire('resume');
 await t.waitFor(()=>assert.equal(by('setup-panel').hidden,false));
 assert.equal(by('recovery-code').textContent,'');
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_vaults').get().n,0);
});

import {memberSchema,fixtureMember,memberSession} from '../ops/reflect-session-fixture.mjs';
import {startComplimentaryTrial} from '../functions/_lib/plus-complimentary-trial.mjs';

test('hosted-shape preview verifies login, existing trial and logout independently of new claims',async t=>{
 const {sql,db}=fixture();t.after(()=>sql.close());
 sql.exec('DROP TABLE member_sessions; DROP TABLE members; DROP TABLE plus_trial_reservations; DROP TABLE plus_complimentary_grants;');
 sql.exec(memberSchema);
 sql.exec('CREATE TABLE plus_orders(customer_id TEXT,brand TEXT,status TEXT)');
 const run=path=>sql.exec(readFileSync(new URL('../ops/'+path,import.meta.url),'utf8'));
 run('reflect-preview-permit.sql');run('complimentary-plus-trial-schema.sql');
 const audit=sql.prepare(readFileSync(new URL('../ops/reflect-release-check.sql',import.meta.url),'utf8'));
 const host='https://1234abcd.kindelora.pages.dev',now=Date.now(),id='offline-preview-owner';
 const env={DB:db,MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:crypto.randomUUID(),
  REFLECT_PREVIEW_MODE:'synthetic-only',KINDELORA_COMPLIMENTARY_TRIAL_ENABLED:'true',
  KINDELORA_COMPLIMENTARY_TRIAL_DB_VERIFIED:'true',KINDELORA_WELLBEING_RELEASE_APPROVED:'false'};
 const account=await fixtureMember(env,id);
 const session=await memberSession(env,host,account);
 const read=async()=>privateRead({env,request:new Request(host+'/api/reflect/read',{method:'POST',
  headers:{origin:host,cookie:session.cookie,'x-reflect-read':'vault'}})});
 assert.equal(audit.get().missing_trial_objects,2);
 assert.equal(audit.get().sessions_outside_roster,1);
 assert.equal((await read()).status,403);
 sql.prepare('INSERT INTO reflect_preview_permit VALUES(1,?,?,?)').run(host,now-2000,now+90000);
 enrollPreview(sql,id);
 assert.equal(audit.get().sessions_outside_roster,0);
 assert.equal((await read()).status,401);
 assert.equal((await startComplimentaryTrial({env,user:{id}})).state,'unavailable');
 assert.equal(audit.get().trials_total,0);
 sql.prepare("INSERT INTO plus_complimentary_trials VALUES(?,?,?,'kin-card-free-trial-v1',NULL)").run(id,now,now+604800000);
 assert.equal((await read()).status,200);
 await session.close();
 assert.equal((await read()).status,401);
 assert.equal(audit.get().sessions_total,0);
 sql.exec('DELETE FROM reflect_preview_permit; DELETE FROM members');
 const {missing_trial_objects,missing_reservation_guards,...residue}=audit.get();
 assert.equal(missing_reservation_guards,4);
 assert.equal(missing_trial_objects,2);
 assert.ok(Object.values(residue).every(n=>n===0));
});

import {onRequestGet as previewPassGet,onRequestPost as previewPassPost} from '../functions/api/member/complimentary-trial.js';

async function trialPreview(t){
 const {sql,envFor}=fixture();t.after(()=>sql.close());
 const {env,cookie}=await envFor('reflect-member-a');
 delete env.PAYFAST_SANDBOX_DB;
 sql.exec('DELETE FROM plus_subscriptions; DROP TABLE plus_trial_reservations; DROP TABLE plus_complimentary_grants; CREATE TABLE plus_orders(customer_id TEXT,brand TEXT,status TEXT);');
 const apply=name=>sql.exec(readFileSync(new URL('../ops/'+name,import.meta.url),'utf8'));
 for(const name of ['reflect-preview-permit.sql','complimentary-plus-trial-schema.sql','founder-plus-schema.sql','plus-trial-schema.sql'])apply(name);
 const host='https://1234abcd.kindelora.pages.dev',now=Date.now();
 sql.prepare('INSERT INTO reflect_preview_permit VALUES(1,?,?,?)').run(host,now-2000,now+600000);
 enrollPreview(sql,'reflect-member-a');
 Object.assign(env,{REFLECT_PREVIEW_MODE:'synthetic-only',REFLECT_PREVIEW_TRIAL_MODE:'synthetic-only',
  KINDELORA_COMPLIMENTARY_TRIAL_ENABLED:'true',KINDELORA_COMPLIMENTARY_TRIAL_DB_VERIFIED:'true',
  KINDELORA_COMPLIMENTARY_TRIAL_CLAIMS_ENABLED:'true',KINDELORA_WELLBEING_RELEASE_APPROVED:'true'});
 const url=host+'/api/member/complimentary-trial';
 const headers={cookie,'sec-fetch-site':'same-origin'};
 const get=(extra={},address=url)=>previewPassGet({env,request:new Request(address,{headers:{...headers,...extra}})});
 const body={action:'start',confirmed:true,expectedMemberId:'reflect-member-a',termsVersion:'kin-card-free-trial-v1'};
 const post=(change={},extra={},address=url)=>previewPassPost({env,request:new Request(address,{method:'POST',
  headers:{...headers,origin:host,'content-type':'application/json',...extra},body:JSON.stringify({...body,...change})})});
 return {sql,env,get,post,apply,url,host,cookie};
}

test('preview trial requires reviewed schemas, active roster and deployment permission on both methods',async t=>{
 const {sql,env,get,post,apply,url,host,cookie}=await trialPreview(t);
 const denied=async(extra={},address=url)=>{
  const r=await get(extra,address);
  assert.deepEqual(await r.json(),{state:'unavailable'});
  assert.equal((await post({},extra,address)).status,403);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM plus_complimentary_trials').get().n,0);
 };
 for(const name of ['REFLECT_PREVIEW_MODE','REFLECT_PREVIEW_TRIAL_MODE']){
  delete env[name];await denied();env[name]='synthetic-only';
 }
 for(const name of ['PAYFAST_SANDBOX_DB','REPORT_INTAKE_DB']){
  env[name]={};await denied();delete env[name];
 }
 await denied({'sec-fetch-site':'cross-site'});
 await denied({'sec-fetch-site':''});
 await denied({origin:'https://kindelora.pages.dev'});
 await denied({cookie:cookie+'; '+cookie});
 await denied({cookie:''});
 await denied({},url+'?test=1');
 const other=host.replace('1234abcd','abcdef12');
 await denied({origin:other},url.replace(host,other));
 sql.exec('DROP TRIGGER plus_trial_no_delete');
 await denied();apply('plus-trial-schema.sql');
 sql.exec('DROP TABLE plus_complimentary_grants');
 await denied();apply('founder-plus-schema.sql');
 assert.equal((await (await get()).json()).state,'eligible');
 sql.exec('DELETE FROM reflect_preview_accounts');
 await denied();enrollPreview(sql,'reflect-member-a');
 sql.exec('DELETE FROM reflect_preview_permit');
 await denied();
});

test('card-free preview consent, entitlement, repeat request and early end leave commercial history empty',async t=>{
 const {sql,env,get,post,host,cookie}=await trialPreview(t);
 const access=async()=>privateRead({env,request:new Request(host+'/api/reflect/read',{method:'POST',
  headers:{cookie,origin:host,'x-reflect-read':'vault'}})});
 assert.equal((await access()).status,401);
 assert.equal((await post({confirmed:false})).status,400);
 assert.equal((await post({expectedMemberId:'other-member'})).status,409);
 assert.equal((await post({termsVersion:'stale'})).status,400);
 assert.equal((await post({extra:'field'})).status,400);
 env.KINDELORA_COMPLIMENTARY_TRIAL_CLAIMS_ENABLED='false';
 assert.equal((await post()).status,409);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM plus_complimentary_trials').get().n,0);
 env.KINDELORA_COMPLIMENTARY_TRIAL_CLAIMS_ENABLED='true';
 const active=await (await post()).json();
 assert.equal(active.state,'active');
 assert.equal((await access()).status,200);
 assert.equal((await (await post()).json()).expiresAtMs,active.expiresAtMs);
 assert.equal((await (await post({action:'end'})).json()).state,'ended');
 assert.equal((await (await get()).json()).state,'ended');
 assert.equal((await post()).status,409);
 assert.equal((await access()).status,401);
 assert.equal(sql.prepare('SELECT count(*) n FROM plus_complimentary_trials WHERE expires_ms-accepted_ms=604800000').get().n,1);
 for(const table of ['plus_orders','plus_subscriptions','plus_trial_reservations','plus_complimentary_grants']){
  assert.equal(sql.prepare('SELECT count(*) n FROM '+table).get().n,0);
 }
});

import {inventorySQL,previewSchemaReady,compareInventory} from '../functions/_lib/reflect-preview-schema.mjs';
import {plan as previewPlan} from '../ops/reflect-preview-plan.mjs';

test('schema plan selects only completely absent dependency files, never partial definitions or untrusted names',async t=>{
 const {sql,apply}=await trialPreview(t);
 const rows=()=>sql.prepare(inventorySQL).all();
 const check=()=>previewPlan(rows());
 const full=rows();
 assert.equal(full.length,13);
 assert.equal((await check()).status,'exact');
 for(const row of full){
  const changed=full.map(x=>x===row?{...x,sql:x.sql+' /* different */'}:x);
  const result=await previewPlan(changed);
  assert.deepEqual(result.changed,[row.name]);
  assert.equal(result.status,'stop');
  assert.deepEqual(result.files,[]);
 }
 await assert.rejects(()=>compareInventory([...full,full[0]]));
 await assert.rejects(()=>compareInventory(null));
 assert.equal(await previewSchemaReady({prepare(){throw Error('unavailable')}}),false);
 sql.exec('CREATE INDEX private_unexpected_name ON reflect_preview_accounts(expires_ms)');
 const extra=await check();
 assert.equal(extra.unexpected,1);
 assert.equal(extra.status,'stop');
 assert.ok(!JSON.stringify(extra).includes('private_unexpected_name'));
 sql.exec('DROP INDEX private_unexpected_name; DROP TRIGGER plus_trial_no_delete');
 assert.equal((await check()).status,'stop');
 sql.exec('DROP TABLE plus_trial_reservations');
 assert.deepEqual((await check()).files,['ops/plus-trial-schema.sql']);
 sql.exec('DROP TABLE plus_complimentary_grants');
 const before=await check();
 assert.equal(before.status,'missing');
 assert.deepEqual(before.files,['ops/founder-plus-schema.sql','ops/plus-trial-schema.sql']);
 assert.equal(before.missing.length,6);
 for(const file of before.files)apply(file.slice(4));
 assert.equal((await check()).status,'exact');
 sql.exec('DROP TABLE reflect_preview_accounts');
 assert.equal((await check()).status,'stop');
});

test('preview rejects same-name altered triggers and tables without issuing access or changing history',async t=>{
 const {sql,get,post,apply}=await trialPreview(t);
 const denied=async()=>{
  assert.deepEqual(await (await get()).json(),{state:'unavailable'});
  assert.equal((await post()).status,403);
  assert.equal(sql.prepare('SELECT count(*) n FROM plus_complimentary_trials').get().n,0);
  assert.equal(sql.prepare('SELECT count(*) n FROM plus_trial_reservations').get().n,0);
 };
 sql.exec('DROP TRIGGER plus_trial_no_delete; CREATE TRIGGER plus_trial_no_delete BEFORE DELETE ON plus_trial_reservations BEGIN SELECT 1; END;');
 await denied();
 sql.exec('DROP TRIGGER plus_trial_no_delete');
 apply('plus-trial-schema.sql');
 sql.exec('DROP TABLE plus_complimentary_grants; CREATE TABLE plus_complimentary_grants(member_id TEXT,brand TEXT,revoked_at TEXT)');
 await denied();
 sql.exec('DROP TABLE plus_complimentary_grants');
 apply('founder-plus-schema.sql');
 assert.equal((await (await get()).json()).state,'eligible');
});

import {buildBatch,bundle} from '../ops/reflect-preview-batch.mjs';

test('preview repair accepts only absent groups and checks both ends of the transaction',async t=>{
 for(const existing of [[],['founder-plus-schema.sql'],['plus-trial-schema.sql']]){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(memberSchema+ migration+'CREATE TABLE plus_customers(id); CREATE TABLE plus_orders(id); CREATE TABLE plus_subscriptions(id);');
  for(const file of [...existing,'complimentary-plus-trial-schema.sql','reflect-preview-permit.sql']){
   db.exec(readFileSync(new URL('../ops/'+file,import.meta.url),'utf8'));
  }
  const rows=()=>db.prepare(inventorySQL).all();
  const before=rows(),batch=await buildBatch(before);
  function run(statements=batch){
   db.exec('BEGIN');
   try{
    for(const {sql,params} of statements)db.prepare(sql).run(...params);
    db.exec('COMMIT');
   }catch(error){db.exec('ROLLBACK');throw error}
  }
  await assert.rejects(buildBatch(before.slice(1).filter(r=>r.name!=='reflect_preview_accounts')));
  await assert.rejects(buildBatch([...before,before[0]]));
  await assert.rejects(buildBatch(before.map(r=>({...r,sql:'DROP TABLE members'}))));
  await assert.rejects(bundle({environment:'production',rows:before}));
  await assert.rejects(bundle({environment:'preview',database:'kindelora-wellbeing-preview',
   uuid:'00000000-0000-4000-8000-000000000002',productionIds:['00000000-0000-4000-8000-000000000001'],rows:before}));
  db.exec('INSERT INTO plus_customers VALUES(1)');
  assert.throws(()=>run(),/CHECK/);
  assert.deepEqual(rows(),before);
  db.exec('DELETE FROM plus_customers');
  const incomplete=batch.slice();
  incomplete.splice(-3,1);
  assert.throws(()=>run(incomplete));
  assert.deepEqual(rows(),before);
  db.exec('CREATE INDEX unexpected_preview_index ON reflect_preview_accounts(member_id)');
  assert.throws(()=>run(),/CHECK/);
  db.exec('DROP INDEX unexpected_preview_index');
  run();
  assert.equal((await compareInventory(rows())).exact,true);
  assert.deepEqual(await buildBatch(rows()),[]);
  assert.throws(()=>run(),/CHECK/);
  assert.equal(db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name='reflect_preview_schema_guard'").get().n,0);
 }
});

import {windowBatches} from '../ops/reflect-preview-window.mjs';

test('preview pair is bound to one immutable origin and a short fixed window',()=>{
 const issued=Date.now()-3000,memberIds=['preview-member-one','preview-member-two'];
 const input={origin:'https://1234abcd.kindelora.pages.dev',issued,expires:issued+600000,memberIds};
 for(const override of [{origin},{origin:input.origin+'/'},{origin:'https://branch.kindelora.pages.dev'},
  {issued:NaN},{expires:issued+900001},{expires:issued},{memberIds:[memberIds[0],memberIds[0]]},
  {memberIds:['real-account',memberIds[1]]},{memberIds:[]}]){
  assert.throws(()=>windowBatches({...input,...override}));
 }
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('PRAGMA foreign_keys=ON;'+memberSchema+migration);
  for(const file of ['founder-plus-schema.sql','plus-trial-schema.sql','complimentary-plus-trial-schema.sql','reflect-preview-permit.sql']){
   db.exec(readFileSync(new URL('../ops/'+file,import.meta.url),'utf8'));
  }
  db.exec('CREATE TABLE plus_customers(id); CREATE TABLE plus_orders(id); CREATE TABLE plus_subscriptions(id);');
  const execute=steps=>{
   db.exec('BEGIN');
   try{
    for(const {sql,params} of steps)db.prepare(sql).run(...params);
    db.exec('COMMIT');
   }catch(error){db.exec('ROLLBACK');throw error}
  };
  const {open,close}=windowBatches(input);
  for(const id of memberIds)db.prepare("INSERT INTO members(id,email_normalized,password_salt,password_hash) VALUES(?,?,'invalid','invalid')").run(id,id+'@example.invalid');
  assert.throws(()=>execute(open),/CHECK/);
  db.exec('UPDATE members SET email_verified_at=CURRENT_TIMESTAMP');
  for(const change of ["disabled_at=CURRENT_TIMESTAMP","email_normalized='other@example.invalid'"]){
   db.exec('UPDATE members SET '+change+" WHERE id='preview-member-one'");
   assert.throws(()=>execute(open),/CHECK/);
   db.exec("UPDATE members SET disabled_at=NULL,email_normalized=id||'@example.invalid'");
  }
  for(const delta of [-60000,60000])assert.throws(()=>execute(windowBatches({...input,issued:issued+delta,expires:input.expires+delta}).open),/CHECK/);
  db.exec('INSERT INTO plus_orders VALUES(1)');
  assert.throws(()=>execute(open),/CHECK/);
  db.exec('DELETE FROM plus_orders');
  execute(open);
  assert.throws(()=>execute(open),/CHECK/);
  db.exec("INSERT INTO member_sessions(token_hash,member_id,expires_at) SELECT id,id,'2099' FROM members");
  const count=table=>db.prepare('SELECT count(*) n FROM '+table).get().n;
  execute(windowBatches({...input,expires:input.expires+1}).close);
  assert.equal(count('member_sessions'),2);
  assert.equal(count('reflect_preview_permit'),1);
  db.exec("DELETE FROM reflect_preview_accounts WHERE member_id='preview-member-one'");
  execute(close);
  execute(close);
  for(const table of ['member_sessions','reflect_preview_accounts','reflect_preview_permit'])assert.equal(count(table),0);
  assert.equal(count('members'),2);
  assert.equal(db.prepare('SELECT count(*) n FROM members WHERE disabled_at IS NOT NULL').get().n,2);
  assert.throws(()=>execute(open),/CHECK/);
 }finally{db.close()}
});

test('switching apps without freeze clears report and rejects a retired session before unlock',async t=>{
 const {by,write,document,window,sql,calls}=await libraryFixture(t);
 await write('Saved','Synthetic report','2026-12-21');
 await by('select-visible').fire();
 await by('print-journal').fire();
 assert.equal(by('report-preview').hidden,false);
 const before=calls.length;
 document.hidden=true;
 await document.fire('visibilitychange');
 assert.equal(by('report-preview').hidden,true);
 assert.equal(by('print-report').children.length,0);
 assert.equal(by('entries').children.length,0);
 assert.equal(by('unlock-panel').hidden,true);
 assert.equal(by('journal-panel').hidden,true);
 await window.fire('focus');
 assert.equal(calls.length,before);
 sql.exec('DELETE FROM member_sessions');
 document.hidden=false;
 await document.fire('visibilitychange');
 await window.fire('focus');
 await t.waitFor(()=>assert.match(by('journal-status').textContent,/Sign in/));
 assert.deepEqual(calls.slice(before).map(c=>c.path),['/api/member/entitlement']);
 assert.equal(by('unlock-panel').hidden,true);
 assert.equal(by('setup-panel').hidden,true);
});

test('a restored page waits for connectivity and clears browser-restored fields before checking access',async t=>{
 const {by,write,document,window,calls,sql}=await libraryFixture(t);
 await write('Saved','Kept','2026-12-21');
 const before=calls.length;
 document.hidden=true;
 await window.fire('pagehide');
 window.navigator={onLine:false};
 await window.listeners.pageshow({persisted:true});
 document.hidden=false;
 await document.fire('visibilitychange');
 assert.equal(calls.length,before);
 const fields=['entry-title','entry-text','library-search','backup-copy','recovery-input','delete-phrase'];
 for(const id of fields)by(id).value='Restored private value';
 window.navigator.onLine=true;
 await window.fire('online');
 await window.fire('focus');
 await document.fire('resume');
 for(const id of fields)assert.equal(by(id).value,'');
 await t.waitFor(()=>assert.equal(by('unlock-panel').hidden,false));
 assert.deepEqual(calls.slice(before).map(c=>c.path),['/api/member/entitlement','/api/reflect/read']);
 assert.equal(by('journal-panel').hidden,true);
 assert.equal(by('entries').children.length,0);
 assert.equal(sql.prepare('SELECT revision FROM reflect_entries').get().revision,1);
});

test('a backgrounded setup must recheck access even if the browser never freezes',async t=>{
 const {by,document,window,control,calls}=await screen(t);
 await by('create-vault').fire();
 const before=calls.length;
 document.hidden=true;
 await document.fire('visibilitychange');
 assert.equal(by('recovery-code').textContent,'');
 assert.equal(by('setup-panel').hidden,true);
 control.failVault=true;
 document.hidden=false;
 await document.fire('visibilitychange');
 await window.fire('focus');
 await t.waitFor(()=>assert.equal(by('retry-access').hidden,false));
 assert.equal(by('unlock-panel').hidden,true);
 assert.equal(by('setup-panel').hidden,true);
 assert.equal(calls.length,before+2);
 control.failVault=false;
 await by('retry-access').fire();
 await t.waitFor(()=>assert.equal(by('setup-panel').hidden,false));
 assert.equal(by('recovery-code').textContent,'');
});

import {checkVaultSchema,query as vaultInventorySQL} from '../ops/reflect-vault-inventory.mjs';

test('vault deployment inventory distinguishes absent, partial, drifted and exact schemas',t=>{
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 db.exec('CREATE TABLE members(id TEXT PRIMARY KEY)');
 const inventory=()=>db.prepare(vaultInventorySQL).all();
 assert.equal(checkVaultSchema(inventory()),'absent');
 assert.throws(()=>checkVaultSchema(null));
 db.exec(migration);
 const rows=inventory();
 assert.equal(checkVaultSchema(rows),'exact');
 assert.equal(checkVaultSchema(rows.slice(1)),'stop');
 assert.equal(checkVaultSchema([rows[0],rows[0],rows[2]]),'stop');
 assert.equal(checkVaultSchema(rows.map(r=>({...r,sql:r.sql.replace('ON DELETE CASCADE','')}))),'stop');
 db.exec('CREATE TRIGGER extra AFTER INSERT ON reflect_entries BEGIN SELECT 1; END');
 assert.equal(checkVaultSchema(inventory()),'stop');
 db.exec('DROP TRIGGER extra; DROP INDEX reflect_entries_updated; CREATE INDEX reflect_entries_updated ON reflect_entries(entry_id)');
 assert.equal(checkVaultSchema(inventory()),'stop');
});

test('setup and deletion distinguish account storage, recovery history and local exports',()=>{
 const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
 const notice=read('privacy.html').split('<section id="reflect-privacy">')[1].split('</section>')[0];
 for(const phrase of ['verified account','encrypted entries','revision numbers','cannot recover','unencrypted','does not delete your journal','database recovery history']){
  assert.ok(notice.includes(phrase),phrase);
 }
 const page=read('wellbeing/reflect-journal.html');
 assert.match(page,/href="\/privacy.html#reflect-privacy"/);
 assert.match(page,/Encrypted records may remain temporarily in recovery history/);
});

test('installing journal tables does not release any production route',async t=>{
 const {sql,envFor}=fixture();t.after(()=>sql.close());
 const {env,cookie}=await envFor();
 const call=(handler,method,path,extra={})=>handler({env,request:new Request(origin+'/api/reflect/'+path,{
  method,headers:{origin,cookie,'content-type':'application/json',...extra}
 })});
 const routes=[[vaultGet,'GET','vault'],[vaultPut,'PUT','vault'],[vaultDelete,'DELETE','vault'],
  [entriesGet,'GET','entries'],[entriesPost,'POST','entries'],[entriesPost,'POST','entry'],
  [entriesDelete,'DELETE','entries'],[privateRead,'POST','read',{'x-reflect-read':'vault'}],
  [privateRead,'POST','read',{'x-reflect-read':'entries'}]];
 env.KINDELORA_WELLBEING_RELEASE_APPROVED='true';
 for(const flag of [undefined,'false','TRUE',true,1,' true ','synthetic-only']){
  if(flag===undefined)delete env.REFLECT_JOURNAL_RELEASE_APPROVED;
  else env.REFLECT_JOURNAL_RELEASE_APPROVED=flag;
  for(const route of routes){
   const response=await call(...route);
   assert.equal(response.status,403);
   assert.match(response.headers.get('cache-control'),/no-store/);
  }
 }
 assert.equal(sql.prepare('SELECT count(*) n FROM reflect_vaults').get().n,0);
 env.REFLECT_JOURNAL_RELEASE_APPROVED='true';
 assert.equal((await call(vaultGet,'GET','vault')).status,200);
 assert.equal((await call(vaultGet,'GET','vault',{cookie:''})).status,401);
 assert.equal((await call(vaultGet,'GET','vault',{origin:'https://example.invalid'})).status,403);
 delete env.REFLECT_JOURNAL_RELEASE_APPROVED;
 assert.equal((await call(vaultGet,'GET','vault')).status,403);
});

test('microphone exception is restricted to opt-in synthetic journal HTML',async()=>{
 const env={DB:{},REFLECT_PREVIEW_MODE:'synthetic-only',REFLECT_VOICE_PREVIEW:'synthetic-only'};
 const preview='https://1234abcd.kindelora.pages.dev/wellbeing/reflect-journal';
 const check=async(url,config)=>{
  const response=await middleware({request:new Request(url),env:config,next:()=>new Response('',{headers:{
   'content-type':'text/html','content-security-policy':"default-src 'self'",
   'permissions-policy':'camera=(), microphone=(), payment=()'
  }})});
  return response.headers;
 };
 const enabled=await check(preview,env);
 assert.equal(enabled.get('permissions-policy'),'camera=(), microphone=(self), payment=()');
 assert.match(enabled.get('content-security-policy'),/media-src blob:/);
 assert.match(enabled.get('cache-control'),/no-store/);
 for(const [url,cfg] of [[preview.replace('1234abcd.',''),env],[preview+'/other',env],
  [preview,{...env,REFLECT_VOICE_PREVIEW:undefined}],[preview,{...env,REPORT_INTAKE_DB:{}}],
  [preview,{...env,PAYFAST_SANDBOX_DB:{}}],[preview.replace('1234abcd','branch'),env]]){
  assert.match((await check(url,cfg)).get('permissions-policy'),/microphone=\(\)/);
 }
});

async function voiceFixture(t){
 const ui=await screen(t,true),{window,by}=ui;
 const events={requests:0,stops:0};
 const track={stop(){events.stops++;}};
 const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
 window.navigator={mediaDevices:{getUserMedia:async()=>{events.requests++;return stream;}}};
 window.setTimeout=fn=>{events.timeout=fn;return 1;};
 window.clearTimeout=()=>{};
 window.SpeechRecognition=class{
  processLocally=false;
  static async available(opts){assert.equal(opts.processLocally,true);return 'available';}
  start(input){assert.equal(input,track);assert.equal(this.processLocally,true);events.engine=this;}
  abort(){}
  stop(){}
 };
 window.MediaRecorder=class{
  mimeType='audio/webm';
  start(){this.state='recording';events.recorder=this;}
  stop(){this.state='inactive';}
 };
 Object.assign(by('story-audio'),{pause(){},load(){},removeAttribute(){this.src='';}});
 await by('create-vault').fire();by('backup-ack').checked=true;
 await by('backup-ack').fire('change');await by('confirm-vault').fire();
 assert.equal(by('story').hidden,false);
 const begin=async()=>{
  by('story-consent').checked=true;
  await by('story-consent').fire('change');
  await by('story-start').fire();
 };
 const finish=()=>{
  events.engine.onresult({results:[{isFinal:true,0:{transcript:'Synthetic take'}}]});
  events.recorder.ondataavailable({data:new Blob(['sample'])});
  events.recorder.onstop();events.engine.onend();
 };
 return {...ui,events,stream,begin,finish};
}

test('voice requires consent and installed local support before requesting a microphone',async t=>{
 const {by,events,window,begin}=await voiceFixture(t);
 await by('story-start').fire();
 assert.equal(events.requests,0);
 window.SpeechRecognition.available=async()=>'downloadable';
 await begin();
 assert.equal(events.requests,0);
 assert.match(by('story-status').textContent,/unavailable/);
 assert.equal(by('story-consent').checked,false);
});

test('voice review, corrected local reading, revision approval and normal encrypted save',async t=>{
 const {by,sql,window,events,calls,begin,finish}=await voiceFixture(t);
 const spoken=[];
 window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
 window.speechSynthesis={getVoices:()=>[{lang:'en-US',localService:true}],cancel(){},speak:u=>spoken.push(u)};
 by('entry-text').value='Existing';
 await begin();
 assert.equal(events.requests,1);
 events.timeout();finish();
 assert.ok(events.stops>0);
 assert.equal(by('story-text').value,'Synthetic take');
 assert.match(by('story-audio').src,/^blob:/);
 await by('entry-form').fire('submit');
 assert.equal(sql.prepare('select count(*) n from reflect_entries').get().n,0);
 by('story-text').value='Corrected words';
 await by('story-text').fire('input');await by('story-listen').fire();
 assert.equal(spoken[0].text,'Corrected words');
 await by('story-add').fire();
 assert.equal(by('entry-text').value,'Existing\n\nCorrected words');
 assert.equal(by('story-audio').src,'');
 assert.equal(by('story-text').value,'');
 by('entry-text').value+=' edited';await by('entry-form').fire('input');
 window.confirm=()=>false;await by('entry-form').fire('submit');
 assert.equal(sql.prepare('select count(*) n from reflect_entries').get().n,0);
 window.confirm=()=>true;await by('entry-form').fire('submit');
 assert.equal(sql.prepare('select count(*) n from reflect_entries').get().n,1);
 assert.doesNotMatch(JSON.stringify(calls),/Corrected words|Synthetic take|blob:/);
});

test('lock stops audio and suppresses late recognition and recorder callbacks',async t=>{
 const {by,events,begin,finish}=await voiceFixture(t);
 await begin();await by('lock-vault').fire();finish();
 assert.ok(events.stops>0);
 assert.equal(by('story').hidden,true);
 assert.equal(by('story-text').value,'');
 assert.equal(by('story-review').hidden,true);
 assert.equal(by('entry-text').value,'');
});

test('discard during pending permission immediately stops a late microphone stream',async t=>{
 const {window,by,events,stream,begin}=await voiceFixture(t);
 let resolve;
 window.navigator.mediaDevices.getUserMedia=()=>new Promise(done=>{resolve=done;});
 const pending=begin();await t.waitFor(()=>assert.ok(resolve));
 await by('story-discard').fire();resolve(stream);await pending;
 assert.equal(events.stops,1);assert.equal(events.engine,undefined);
});

test('production hides the voice check and ignores even a synthetic click',async t=>{
 const {by,window}=await screen(t);
 assert.equal(by('story-support').hidden,true);
 let probes=0;
 window.SpeechRecognition=class{static available(){probes++;}};
 await by('story-check').fire();
 assert.equal(probes,0);
 assert.equal(by('story-result').textContent,'');
});

test('preview checks installed local English support before setup without audio, network or downloads',async t=>{
 const {by,window,calls,document}=await screen(t,true);
 const count=calls.length,langs=[];
 let sideEffects=0;
 window.navigator={mediaDevices:{getUserMedia(){sideEffects++;}}};
 window.MediaRecorder=class{constructor(){sideEffects++;}};
 window.webkitSpeechRecognition=class{
  processLocally=false;
  start(){sideEffects++;}
  static install(){sideEffects++;}
  static async available({langs:[lang],processLocally}){
   assert.equal(processLocally,true);langs.push(lang);
   return lang==='en-GB'?'available':'downloadable';
  }
 };
 assert.equal(by('story-support').hidden,false);
 await by('story-check').fire();
 assert.deepEqual(langs,['en-ZA','en-US','en-GB']);
 assert.match(by('story-result').textContent,/en-GB/);
 assert.equal(by('story-check').disabled,false);
 assert.equal(calls.length,count);
 assert.equal(sideEffects,0);
 assert.equal(by('journal-panel').hidden,true);
});

test('uninstalled speech pack never triggers capture or implicit installation',async t=>{
 const {by,window,events,begin}=await voiceFixture(t);
 let installs=0;
 window.SpeechRecognition.install=()=>installs++;
 window.SpeechRecognition.available=async()=>'downloadable';
 await by('story-check').fire();
 assert.match(by('story-result').textContent,/speech pack/);
 await begin();
 assert.equal(events.requests,0);
 assert.equal(installs,0);
});

test('recognizer without a usable local-only control never starts',async t=>{
 const {window,events,begin,by}=await voiceFixture(t);
 window.SpeechRecognition=class{static async available(){return 'available';}};
 await begin();
 assert.equal(events.requests,0);
 assert.match(by('story-status').textContent,/unavailable/);
});

test('South African English goes first and is used by the actual capture path',async t=>{
 const {window,events,begin,by}=await voiceFixture(t);
 window.SpeechRecognition.available=async({langs})=>langs[0]==='en-ZA'?'available':'unavailable';
 await begin();
 assert.equal(events.engine.lang,'en-ZA');
 await by('story-discard').fire();
 assert.equal(events.stops,1);
});

test('weekly highlights use recurring words locally and save only after explicit editing and saving',async t=>{
 const {by,write,sql,calls}=await libraryFixture(t);
 await write('Old','Outside time window','2001-01-01');
 await write('A','Morning arrived. Garden flowers bloomed!','');
 await write('B','Garden birds sang.','');
 await by('review-week').fire();
 const count=calls.length;
 assert.equal(by('highlight-text').value,'');
 await by('suggest-highlights').fire();
 assert.equal(calls.length,count);
 const draft=by('highlight-text').value;
 assert.match(draft,/Garden flowers bloomed!/);
 assert.match(draft,/Garden birds sang/);
 assert.doesNotMatch(draft,/Outside|Morning/);
 by('highlight-text').value='Edited reflection';
 await by('approve-highlights').fire();
 assert.equal(by('entry-kind').value,'weekly');
 assert.equal(by('entry-text').value,'Edited reflection');
 assert.equal(by('highlight-text').value,'');
 assert.equal(sql.prepare('select count(*) n from reflect_entries').get().n,3);
 await by('entry-form').fire('submit');
 assert.equal(sql.prepare('select count(*) n from reflect_entries').get().n,4);
 assert.doesNotMatch(JSON.stringify(calls),/Edited reflection|Garden flowers/);
});

test('monthly highlights deduplicate excerpts, cap suggestions and respect discard and lock',async t=>{
 const {by,write}=await libraryFixture(t);
 for(let n=0;n<7;n++)await write('Moment','Walk number '+n+'.','');
 await write('Repeat','Walk number 6.','');
 await by('review-month').fire();
 await by('suggest-highlights').fire();
 const lines=by('highlight-text').value.split('\n\n');
 assert.equal(lines.length,5);assert.equal(new Set(lines).size,5);
 await by('discard-highlights').fire();
 assert.equal(by('highlight-text').value,'');
 await by('suggest-highlights').fire();
 await by('lock-preview').fire();
 assert.equal(by('highlight-text').value,'');
 assert.equal(by('highlight-box').hidden,true);
});

test('edits during approval must be reviewed again before monthly draft creation',async t=>{
 const {by,write,control}=await libraryFixture(t);
 await write('Today','An ordinary day.','');
 await by('review-month').fire();await by('suggest-highlights').fire();
 let release;control.hold='entries';control.wait=new Promise(done=>{release=done;});
 const waiting=by('approve-highlights').fire();
 by('highlight-text').value='Updated while waiting';
 release();await waiting;
 assert.match(by('highlight-note').textContent,/approve them again/);
 assert.equal(by('report-preview').hidden,false);
 await by('approve-highlights').fire();
 assert.equal(by('entry-kind').value,'monthly');
 assert.equal(by('entry-text').value,'Updated while waiting');
});

test('removed source invalidates highlights without replacing a previous draft',async t=>{
 const {by,write,sql}=await libraryFixture(t);
 await write('Today','Sample words','');
 await by('new-entry').fire();by('entry-text').value='Previous draft';await by('entry-form').fire('input');
 await by('review-week').fire();await by('suggest-highlights').fire();
 sql.exec('delete from reflect_entries');
 await by('approve-highlights').fire();
 assert.equal(by('highlight-text').value,'');
 assert.equal(by('entry-text').value,'Previous draft');
 assert.match(by('journal-status').textContent,/selection changed/i);
});

test('local library search handles literal phrases, all or any terms, scope and safe highlights',async t=>{
 const {by,write,calls}=await libraryFixture(t);
 await write('Garden','A quiet walk. <script> [a+b]','2025-04-19');
 await write('Morning','Garden walk','2026-04-19');
 const count=calls.length;
 const search=async text=>{by('library-search').value=text;await by('library-search').fire('input');return by('entries').children;};
 const set=async(id,value)=>{by(id).value=value;await by(id).fire('change');};
 const phrase=await search('QUIET walk');
 assert.equal(phrase.length,1);
 assert.equal(phrase[0].children[2].children[1].textContent,'quiet walk');
 assert.equal((await search('[a+b]'))[0].children[2].children[1].textContent,'[a+b]');
 assert.equal((await search('<script>'))[0].children[2].children[1].textContent,'<script>');
 await set('library-match','all');
 assert.equal((await search('garden quiet'))[0].children[1].children[1].textContent,'Garden');
 await set('library-scope','words');
 assert.match(by('entries').children[0].textContent,/No matches/);
 await set('library-match','any');
 assert.equal(by('entries').children.length,2);
 await set('library-scope','title');
 assert.equal(by('entries').children.length,1);
 await by('select-visible').fire();
 await set('library-order','oldest');
 assert.equal(by('print-journal').disabled,true);
 await search('');
 assert.equal(by('entries').children[0].children[1].textContent,'Garden');
 assert.equal(calls.length,count);
 await by('lock-vault').fire();
 for(const [id,value] of [['library-match','phrase'],['library-scope','both'],['library-order','recent'],['library-search','']])assert.equal(by(id).value,value);
});

test('historical filters cover the previous year and current quarter with inclusive boundaries',async t=>{
 const {by,write}=await libraryFixture(t);
 const now=new Date(),year=now.getFullYear(),quarter=1+3*Math.floor(now.getMonth()/3);
 await write('First','A',String(year-1)+'-01-01');
 await write('Last','B',String(year-1)+'-12-31');
 await write('This quarter','C',year+'-'+String(quarter).padStart(2,'0')+'-01');
 for(const [value,n] of [['year',1],['quarter',1],['last-year',2]]){
  by('library-period').value=value;await by('library-period').fire('change');
  assert.equal(by('entries').children.length,n);
  assert.ok(by('entries').children[0].children.length);
 }
});

test('patterns are opt-in, scoped, counted once per entry and link back to original words',async t=>{
 const {by,write,calls}=await libraryFixture(t);
 await write('Old','Sleep and quiet','2000-01-01');
 await write('Sleep','Sleep and sleep.','');
 await write('Next','Rest and quiet.','');
 await by('review-week').fire();
 const list=by('insight-list'),count=calls.length;
 assert.equal(list.hidden,true);
 await by('insight-toggle').fire();
 assert.equal(list.children.length,1);
 const card=list.children[0];
 assert.equal(card.children[0].textContent,'Rest · 2 of 2 entries');
 await card.children[2].fire();
 assert.match(by('review-position').textContent,/Entry 1 of 2/);
 await card.children[2].fire();
 assert.match(by('review-position').textContent,/Entry 2 of 2/);
 assert.equal(calls.length,count);
 await by('insight-toggle').fire();
 assert.equal(list.children.length,0);
 await by('insight-toggle').fire();
 await by('lock-preview').fire();
 assert.equal(list.children.length,0);
 assert.equal(list.hidden,true);
});

test('suggestions require consent, lock first and never transfer a journal query or words',async t=>{
 const {by,write,window,calls}=await libraryFixture(t);
 await write('Goal','An example habit','');
 await write('Milestone','Another example habit','');
 await by('review-month').fire();await by('insight-toggle').fire();
 const button=by('insight-list').children[0].children[3],visits=[],count=calls.length;
 window.location={assign(url){
  assert.equal(by('journal-panel').hidden,true);
  assert.equal(by('entry-text').value,'');
  assert.equal(by('insight-list').children.length,0);
  visits.push(url);
 }};
 window.confirm=()=>false;await button.fire();
 assert.equal(by('report-preview').hidden,false);
 assert.deepEqual(visits,[]);
 window.confirm=()=>true;await button.fire();await button.fire();
 assert.deepEqual(visits,['/wellbeing/member-hub.html#guided-journeys']);
 assert.equal(calls.length,count);
});

test('no patterns inferred for a single entry, even with many mentions',async t=>{
 const {by,write}=await libraryFixture(t);
 await write('Gratitude','Grateful for kindness, sleep and gratitude.','');
 await by('review-week').fire();await by('insight-toggle').fire();
 assert.match(by('insight-list').children[0].textContent,/No repeated topics/);
 await by('back-library').fire();
 assert.equal(by('insight-list').children.length,0);
});

test('custom comparisons use selected entries only, keep same-day entries together and link to first and latest matches',async t=>{
 const {by,write,calls,sql}=await libraryFixture(t);
 await write('First','Morning walks. Morning walks.','2026-01-01');
 // Same-day results use updated_at and a random ID as a tie-breaker.
 // Make this fixture's first write unambiguously earlier than the next one.
 sql.exec("UPDATE reflect_entries SET updated_at='2026-01-01 00:00:00'");
 await write('Another','Green hills.','2026-01-01');
 await write('MORNING WALKS','By the sea.','2026-03-01');
 await by('select-visible').fire();await by('print-journal').fire();
 const count=calls.length;
 by('compare-phrase').value='morning walks';
 await by('insight-toggle').fire();
 assert.match(by('compare-note').textContent,/2 of 3.*2026-03-01/);
 const card=by('insight-list').children[0];
 assert.equal(card.children[3].textContent,'Earlier · 1 of 2 entries. Later · 1 of 1 entries.');
 await card.children[5].fire();assert.match(by('review-position').textContent,/Entry 3 of 3/);
 await card.children[4].fire();assert.match(by('review-position').textContent,/Entry 1 of 3/);
 by('compare-phrase').value='Something else';await by('compare-phrase').fire('input');
 assert.equal(by('insight-list').children.length,0);
 await card.children[5].fire();assert.match(by('review-position').textContent,/Entry 1 of 3/);
 assert.equal(calls.length,count);
 await by('lock-preview').fire();
 assert.equal(by('compare-phrase').value,'');
 assert.equal(by('compare-note').textContent,'');
});

test('member-chosen boundary is inclusive, invalid boundaries rejected, single match can start a private unsaved draft',async t=>{
 const {by,write,sql}=await libraryFixture(t);
 await write('First','An [example].','2025-01-01');
 await write('Later','A day out.','2026-01-01');
 await by('select-visible').fire();await by('print-journal').fire();
 by('compare-phrase').value='[example]';
 by('compare-date').value='2025-01-01';await by('insight-toggle').fire();
 assert.match(by('compare-note').textContent,/both before/);
 assert.equal(by('insight-list').hidden,true);
 by('compare-date').value='2026-01-01';await by('insight-toggle').fire();
 const card=by('insight-list').children[0];
 assert.match(card.children[3].textContent,/Earlier · 1 of 1 entries. Later · 0 of 1 entries/);
 await card.children.find(n=>n.textContent==='Reflect on this question').fire();
 assert.match(by('entry-title').value,/What did these words mean/);
 assert.equal(by('entry-kind').value,'free');
 assert.equal(by('entry-text').value,'');
 assert.equal(by('compare-date').value,'');
 assert.equal(sql.prepare('select count(*) n from reflect_entries').get().n,2);
});

test('summary playback requires local voice and consent, reads edits verbatim and cancels on edit or lock',async t=>{
 const {window,by,write,calls}=await libraryFixture(t);
 const voices=[{lang:'en-GB',localService:false,voiceURI:'remote'}],parts=[];
 let cancellations=0;
 window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
 window.speechSynthesis={getVoices:()=>voices,speak:part=>parts.push(part),cancel(){cancellations++;}};
 await write('Day','Fictional source','');
 await by('review-week').fire();await by('suggest-highlights').fire();
 const count=calls.length;
 by('highlight-text').value='My edited words. '.repeat(22);
 await by('read-highlights').fire();
 assert.equal(parts.length,0);
 voices.push({lang:'en-ZA',voiceURI:'device',localService:true});
 window.confirm=()=>false;await by('read-highlights').fire();
 assert.equal(parts.length,0);
 window.confirm=()=>true;await by('read-highlights').fire();
 assert.equal(parts[0].voice,voices[1]);
 assert.match(parts[0].text,/^My edited words/);
 by('highlight-text').value='Different words';await by('highlight-text').fire('input');
 parts[0].onend();assert.equal(parts.length,1);assert.equal(cancellations,1);
 await by('read-highlights').fire();assert.equal(parts[1].text,'Different words');
 await by('lock-preview').fire();parts[1].onend();
 assert.equal(parts.length,2);assert.equal(cancellations,2);
 assert.equal(by('highlight-audio-status').textContent,'');
 assert.equal(calls.length,count);
});

test('long summary playback preserves all characters and discard stops subsequent speech',async t=>{
 const {window,by,write}=await libraryFixture(t);
 const local={lang:'en-US',localService:true,voiceURI:'device'},parts=[];
 window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
 window.speechSynthesis={getVoices:()=>[local],speak:part=>parts.push(part),cancel(){}};
 await write('Friday','Fictional words','');await by('review-month').fire();
 await by('suggest-highlights').fire();
 const words='a'.repeat(179)+'🌱'+' a new day'.repeat(60);
 by('highlight-text').value=words;
 await by('read-highlights').fire();
 for(let n=0;n<parts.length&&n<10;n++)parts[n].onend();
 assert.equal(parts.map(p=>p.text).join(''),words);
 assert.equal(parts[0].text.length,179);
 assert.equal(by('highlight-audio-status').textContent,'End of summary.');
 await by('read-highlights').fire();const length=parts.length;
 await by('discard-highlights').fire();parts.at(-1).onend();
 assert.equal(parts.length,length);
 assert.equal(by('highlight-text').value,'');
});

async function growthFixture(t){
 const ui=await libraryFixture(t),{by,write}=ui;
 await write('Old','Old family gathering','2000-01-01');
 await write('Study','Learning with family. Family lunch.','');
 await write('Lesson','A new skill with my friends.','');
 await by('review-week').fire();
 await by('insight-toggle').fire();
 const cards=by('insight-list').children;
 const card=cards.find(c=>c.children[0].textContent.startsWith('Connections'));
 const planButton=card.children.find(n=>n.textContent==='Plan one small step');
 return {...ui,card,planButton};
}

test('related topics count shared entries once, only within the review, and write nothing',async t=>{
 const {by,card,sql,calls,planButton}=await growthFixture(t);
 assert.equal(card.children[0].textContent,'Connections · 2 of 2 entries');
 const note=card.children.find(n=>n.className==='related-topics');
 assert.match(note.textContent,/Learning \(2\)/);
 assert.equal(by('growth-plan').hidden,true);
 const count=calls.length;
 await planButton.fire();
 assert.match(by('growth-question').textContent,/time together/);
 assert.equal(by('growth-step').value,'');
 assert.match(by('growth-step').placeholder,/conversation/);
 await by('growth-preview').fire();
 assert.match(by('growth-note').textContent,/one small step/);
 assert.equal(calls.length,count);
 assert.equal(sql.prepare('select count(*) n from reflect_entries').get().n,3);
});

test('member-written step, fallback and date require review then an explicit encrypted save',async t=>{
 const {by,sql,calls,planButton}=await growthFixture(t);
 await planButton.fire();
 by('growth-step').value='Take a short walk';
 by('growth-meaning').value='A personal intention';
 by('growth-cue').value='After lunch';
 by('growth-fallback').value='One minute outside';
 by('growth-review').value='2000-01-01';
 await by('growth-preview').fire();
 assert.match(by('growth-note').textContent,/later date/);
 by('growth-review').value='2099-12-31';
 await by('growth-preview').fire();
 const draft=by('highlight-text').value;
 assert.match(draft,/A personal intention[\s\S]+Take a short walk[\s\S]+After lunch[\s\S]+One minute outside[\s\S]+2099-12-31/);
 assert.doesNotMatch(draft,/conversation|Family lunch|Old family/);
 assert.equal(by('growth-step').value,'');
 assert.equal(by('read-highlights').textContent,'Listen to my plan');
 by('highlight-text').value=draft+' edited';
 await by('approve-highlights').fire();
 assert.equal(by('entry-title').value,'My next step · Connections');
 assert.equal(by('entry-kind').value,'free');
 assert.equal(by('entry-text').value,draft+' edited');
 assert.equal(by('entry-form').dataset.entryId,undefined);
 assert.equal(sql.prepare('select count(*) n from reflect_entries').get().n,3);
 await by('entry-form').fire('submit');
 assert.equal(sql.prepare('select count(*) n from reflect_entries').get().n,4);
 assert.doesNotMatch(JSON.stringify(calls),/personal intention|Take a short walk|One minute outside/);
});

test('plan replacement can be declined and a lock clears all fields and invalidates old controls',async t=>{
 const {by,window,planButton}=await growthFixture(t);
 await planButton.fire();
 const ids=['meaning','step','cue','fallback','review'];
 for(const id of ids)by('growth-'+id).value='Secret';
 window.confirm=()=>false;
 await by('suggest-highlights').fire();
 assert.equal(by('growth-step').value,'Secret');
 await by('lock-preview').fire();
 await planButton.fire();
 for(const id of ids)assert.equal(by('growth-'+id).value,'');
 assert.equal(by('growth-plan').hidden,true);
 assert.equal(by('growth-question').textContent,'');
 assert.equal(by('growth-step').placeholder,'');
 assert.equal(by('highlight-text').value,'');
});

test('changed source prevents plan adoption and cancellation clears context',async t=>{
 const {by,sql,planButton}=await growthFixture(t);
 await planButton.fire();
 by('growth-step').value='An example';
 await by('growth-cancel').fire();
 assert.equal(by('growth-step').value,'');
 await planButton.fire();
 by('growth-step').value='Private plan';
 await by('growth-preview').fire();
 sql.exec('DELETE FROM reflect_entries');
 await by('approve-highlights').fire();
 assert.equal(by('highlight-text').value,'');
 assert.notEqual(by('entry-text').value,'Private plan');
 assert.equal(by('read-highlights').textContent,'Listen to my summary');
 assert.match(by('journal-status').textContent,/selection changed/i);
});

function progressCard(by,title){
 return by('entries').children.find(card=>card.children[1]?.textContent===title);
}
function progressButton(card,label){
 return card.children.find(child=>child.textContent===label);
}
async function progressFixture(t){
 const ui=await screen(t),{by,window}=ui;
 window.confirm=()=>true;
 await by('create-vault').fire();
 const code=by('recovery-code').textContent;
 by('backup-ack').checked=true;
 await by('confirm-vault').fire();
 by('entry-title').value='A private intention';
 by('entry-text').value='Take a short walk';
 by('entry-date').value='2026-01-01';
 by('progress-mode').value='plan';
 await by('entry-form').fire('input');
 await by('entry-form').fire('submit');
 const original=by('entry-form').dataset.entryId;
 async function checkIn(outcome,date,words){
  await progressButton(progressCard(by,'A private intention'),'Check in').fire();
  assert.equal(by('entry-form').dataset.entryId,undefined);
  by('progress-mode').value=outcome;await by('progress-mode').fire('change');
  by('entry-date').value=date;by('entry-text').value=words;
  await by('entry-form').fire('input');await by('entry-form').fire('submit');
 }
 return {...ui,original,checkIn,code};
}

test('encrypted check-ins survive lock and unlock and preserve the original revision',async t=>{
 const {by,sql,original,checkIn,code,calls}=await progressFixture(t);
 await checkIn('started','2026-02-02','Walked for ten minutes');
 await checkIn('adapted','2026-02-06','Took a different route');
 const rows=sql.prepare('SELECT * FROM reflect_entries').all();
 assert.equal(rows.length,3);
 assert.equal(rows.find(row=>row.entry_id===original).revision,1);
 assert.doesNotMatch(JSON.stringify(rows),/Took a different route|Walked for ten|private intention|adapted/);
 const writes=calls.filter(c=>c.path==='/api/reflect/entries'&&c.method==='POST');
 assert.equal(writes.length,3);
 for(const {opts} of writes){
  assert.deepEqual(Object.keys(JSON.parse(opts.body)).sort(),['ciphertext','entryId','iv','revision']);
 }
 await by('lock-vault').fire();
 assert.equal(by('progress-source').textContent,'');assert.equal(by('progress-mode').value,'');
 by('recovery-input').value=code;await by('unlock-vault').fire();
 const root=progressCard(by,'A private intention');
 assert.match(root.children.find(n=>n.className==='progress-label').textContent,/2 check-ins.*I changed my approach/);
 await progressButton(root,'View progress').fire();
 assert.equal(by('entries').children.length,3);
 assert.equal(by('entries').children[0].children[1].textContent,'A private intention');
 assert.match(by('timeline-title').textContent,/private intention/);
 await by('lock-vault').fire();
 assert.equal(by('timeline-title').textContent,'');
 assert.equal(by('timeline-bar').hidden,true);
});

test('history filters isolate plans and updates, preserve edits and clear selection',async t=>{
 const {by,checkIn,sql,original}=await progressFixture(t);
 await checkIn('started','2026-03-01','Began today');
 await by('select-visible').fire();
 by('progress-filter').value='checks';await by('progress-filter').fire('change');
 assert.equal(by('entries').children.length,1);
 assert.equal(by('print-journal').disabled,true);
 const check=progressCard(by,'My check-in');
 assert.equal(progressButton(check,'Check in'),undefined);
 await progressButton(check,'Edit').fire();
 assert.equal(by('progress-mode').value,'started');
 by('progress-mode').value='completed';await by('entry-form').fire('input');
 await by('entry-form').fire('submit');
 by('progress-filter').value='plans';await by('progress-filter').fire('change');
 assert.equal(by('entries').children.length,1);
 const root=progressCard(by,'A private intention');
 assert.match(root.children.find(n=>n.className==='progress-label').textContent,/I completed it/);
 assert.equal(sql.prepare('select revision from reflect_entries where entry_id=?').get(original).revision,1);
 await progressButton(root,'View progress').fire();
 assert.equal(by('entries').children.length,2);
 await by('exit-timeline').fire();
 assert.equal(by('timeline-bar').hidden,true);
});

test('check-in needs a member selected outcome, and New entry removes its link',async t=>{
 const {by,checkIn,sql}=await progressFixture(t);
 await checkIn('','2026-03-01','Unfinished');
 assert.match(by('journal-status').textContent,/Choose your progress/);
 assert.equal(sql.prepare('select count(*) n from reflect_entries').get().n,1);
 await by('new-entry').fire();
 assert.equal(by('progress-source').textContent,'');
 assert.equal(by('progress-group').disabled,true);
 assert.equal(by('progress-mode').value,'');
});

test('deleting a root retains separate private check-ins without retaining the root title',async t=>{
 const {by,checkIn,sql,window}=await progressFixture(t);
 await checkIn('paused','2026-02-02','Taking a break');
 let warning='';
 window.confirm=message=>{warning=message;return true;};
 await progressButton(progressCard(by,'A private intention'),'Delete').fire();
 assert.match(warning,/check-ins will remain/);
 assert.equal(sql.prepare('select count(*) n from reflect_entries').get().n,1);
 assert.doesNotMatch(by('progress-source').textContent,/private intention/);
 const check=progressCard(by,'My check-in');
 await progressButton(check,'View progress').fire();
 assert.equal(by('timeline-title').textContent,'Original reflection unavailable');
 assert.equal(by('entries').children[0].children[2].textContent,'Taking a break');
});

test('approved next step starts as a plan and remains editable before any write',async t=>{
 const {by,planButton,sql}=await growthFixture(t);
 await planButton.fire();by('growth-step').value='Go for a short walk';
 await by('growth-preview').fire();await by('approve-highlights').fire();
 assert.equal(by('progress-mode').value,'plan');
 assert.equal(sql.prepare('select count(*) n from reflect_entries').get().n,3);
 await by('entry-form').fire('submit');
 const card=progressCard(by,'My next step · Connections');
 assert.ok(progressButton(card,'Check in'));
});

test('selected progress offers a local step, links to evidence and clears on lock',async t=>{
 const {by,checkIn,calls}=await progressFixture(t);
 await checkIn('started','2026-02-02','Outdoors');
 await checkIn('paused','2026-02-04','Rain');
 await by('select-visible').fire();await by('print-journal').fire();
 const count=calls.length;
 await by('insight-toggle').fire();
 const [title,history,step,read,reflect]=by('insight-list').children[0].children;
 assert.match(title.textContent,/A private intention/);
 assert.match(history.textContent,/I started \(1\).*I paused \(1\)/);
 assert.match(step.textContent,/leave this on hold/);
 await read.fire();assert.match(by('review-position').textContent,/Entry 3 of 3/);
 assert.equal(calls.length,count);
 await by('lock-vault').fire();await reflect.fire();
 assert.equal(by('insight-list').children.length,0);
 assert.equal(by('entry-text').value,'');
});

test('checks-only review hides parent title and avoids guessing same-day order',async t=>{
 const {by,checkIn}=await progressFixture(t);
 await checkIn('completed','2026-02-04','Sun');
 await checkIn('paused','2026-02-04','Rain');
 by('progress-filter').value='checks';await by('progress-filter').fire('change');
 await by('select-visible').fire();await by('print-journal').fire();
 await by('insight-toggle').fire();
 const [title,,step]=by('insight-list').children[0].children;
 assert.match(title.textContent,/Selected check-ins/);
 assert.match(step.textContent,/different labels/);
});

async function recapFixture(t){
 const ui=await libraryFixture(t);
 const {write,by,document,window,control}=ui;
 for(const [day,text] of ['A walk','A walk','Family and rest','Family and rest again'].entries()){
  await write('Private title',text,'2026-01-0'+(day+1));
 }
 await by('select-visible').fire();await by('print-journal').fire();
 await by('build-recap').fire();
 const files=[],original=document.createElement;
 document.createElement=tag=>tag==='a'?{click(){files.push({name:this.download,body:fetch(this.href).then(r=>r.arrayBuffer())});}}:original(tag);
 const data=readFileSync(new URL('../assets/audio/reflect-phrases-v1.json',import.meta.url));
 const hash=Buffer.from(await crypto.subtle.digest('SHA-256',data)).toString('base64');
 const requests=[];
 window.atob=atob;
 control.pack=async opts=>{requests.push(opts);return new Response(data);};
 return {...ui,files,requests,hash,pack:JSON.parse(data)};
}

test('recap uses distinct days, links to sources, and offers a voluntary journey without journal data',async t=>{
 const {by,window}=await recapFixture(t);
 const text=by('recap-text').textContent;
 assert.match(text,/rest.*relationships.*later half.*together in the same entry/);
 assert.doesNotMatch(text,/Private title|Family and rest/);
 const [title,read,plan,explore]=by('recap-details').children[0].children;
 assert.match(title.textContent,/Rest · 2 days · 2 of 4/);
 await read.fire();assert.match(by('review-position').textContent,/Entry 3 of 4/);
 await plan.fire();assert.match(by('growth-heading').textContent,/Rest/);
 let url='';window.location={assign:value=>{url=value;}};
 window.confirm=()=>false;await explore.fire();assert.equal(url,'');
 window.confirm=()=>true;await explore.fire();
 assert.equal(url,'/wellbeing/member-hub.html#sleep-sanctuary');
 assert.equal(by('recap-text').textContent,'');
 assert.equal(by('recap-details').children.length,0);
 await plan.fire();assert.equal(by('growth-plan').hidden,true);
});

test('MP3 export requires consent, one fixed anonymous pack, matching integrity and fresh selected records',async t=>{
 const {by,window,requests,calls,hash,pack,files}=await recapFixture(t);
 const count=calls.length;
 window.confirm=()=>false;await by('recap-file').fire();
 assert.equal(requests.length,0);assert.equal(files.length,0);
 window.confirm=message=>{assert.match(message,/unencrypted MP3/);return true;};
 await by('recap-file').fire();
 assert.equal(requests.length,1);
 assert.equal(requests[0].credentials,'omit');assert.equal(requests[0].referrerPolicy,'no-referrer');
 assert.equal(requests[0].integrity,'sha256-'+hash);
 assert.deepEqual(calls.slice(count).map(x=>x.path),['/api/reflect/read']);
 assert.equal(files[0].name,'kindelora-reflect.mp3');
 const expected=['selection','Rest','Connections','recent','both','tryRest','close'];
 assert.deepEqual(Buffer.from(await files[0].body),Buffer.concat(expected.map(k=>Buffer.from(pack[k],'base64'))));
});
test('changed journal or a lock during an audio request prevents exporting',async t=>{
 const {by,sql,files,control}=await recapFixture(t);
 sql.prepare('DELETE FROM reflect_entries WHERE entry_id=(SELECT entry_id FROM reflect_entries LIMIT 1)').run();
 await by('recap-file').fire();assert.equal(files.length,0);
 assert.equal(by('recap-text').textContent,'');
 await by('clear-filters').fire();
 await by('select-visible').fire();await by('print-journal').fire();await by('build-recap').fire();
 let release;
 control.pack=()=>new Promise(resolve=>{release=resolve;});
 const work=by('recap-file').fire();
 await by('lock-preview').fire();
 release(new Response('{}'));await work;
 assert.equal(files.length,0);assert.equal(by('recap-note').textContent,'');
});
test('weekly and monthly recap respects period, avoids single-day trends and stops on close',async t=>{
 const {by,write,window}=await libraryFixture(t);
 await write('Old','Family and friends','2000-01-01');
 await write('First','Family','');await write('Second','Family','');
 const parts=[];let stops=0;
 window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
 window.speechSynthesis={getVoices:()=>[{lang:'en-ZA',voiceURI:'local',localService:true}],speak:p=>parts.push(p),cancel(){stops++;}};
 for(const period of ['week','month']){
  await by('review-'+period).fire();await by('build-recap').fire();
  assert.match(by('recap-text').textContent,new RegExp('your '+period+'.*single day'));
  assert.equal(by('recap-details').children.length,0);
  await by('read-recap').fire();assert.equal(parts.at(-1).text,by('recap-text').textContent);
  await by('back-library').fire();assert.equal(by('recap-text').textContent,'');
 }
 assert.equal(stops,2);
});
test('latest pause gives space instead of a prescribed action and a missing pack is recoverable',async t=>{
 const {by,checkIn,control}=await progressFixture(t);
 await checkIn('started','2026-02-02','Rest');
 await checkIn('paused','2026-02-04','Rest');
 await by('select-visible').fire();await by('print-journal').fire();await by('build-recap').fire();
 assert.match(by('recap-text').textContent,/marked a pause/);
 assert.doesNotMatch(by('recap-text').textContent,/before bed/);
 control.pack=()=>new Response('',{status:503});
 await by('recap-file').fire();
 assert.match(by('recap-note').textContent,/unavailable/);
 assert.equal(by('recap-file').disabled,false);
});
test('member phrase discovery counts days once and keeps words out of audio, reports and later reviews',async t=>{
 const {by,write}=await libraryFixture(t);
 await write('Title only','Morning walks, morning walks. Sunday lunch.','2026-01-01');
 await write('Title only','Sunday lunch.','2026-01-01');
 await write('Title only','MORNING walks.','2026-01-02');
 await by('select-visible').fire();await by('print-journal').fire();await by('build-recap').fire();
 const list=by('recap-phrases');
 assert.equal(list.children.length,0);
 await by('find-phrases').fire();
 assert.equal(list.children.length,1);
 assert.match(list.children[0].textContent,/morning walks.*2 days/);
 assert.doesNotMatch(by('recap-text').textContent,/morning walks/i);
 await list.children[0].fire();await list.children[0].fire();
 assert.match(by('review-position').textContent,/Entry 3 of 3/);
 await by('lock-preview').fire();assert.equal(list.children.length,0);
 assert.equal(list.hidden,true);
});

async function historyFixture(t){
 const ui=await libraryFixture(t);
 const {by,write}=ui;
 await write('Older','Family','2025-11-21','small-victory');
 await write('First','Read','2025-12-01');
 await write('Second','Rest','2025-12-02');
 await write('Duplicate','Rest again','2025-12-02');
 await write('Third','Read','2025-12-03');
 await write('Next','Rest with family','2026-02-01');
 await write('Again','Family rest','2026-02-02');
 await write('Last','Read','2026-02-03');
 await by('review-history').fire();
 return ui;
}
function historyCard(by,name){
 return by('history-body').children.find(c=>c.children[0].textContent.startsWith(name));
}
test('history spans year boundaries, omits gaps and counts writing days once per theme',async t=>{
 const {by,calls}=await historyFixture(t);
 assert.equal(by('earlier-month').value,'2025-12');
 assert.equal(by('later-month').value,'2026-02');
 assert.equal(by('later-month').children.length,3);
 const card=historyCard(by,'Rest');
 assert.match(card.children[0].textContent,/larger share/);
 assert.match(card.children[1].textContent,/December 2025 · 1 of 3/);
 assert.match(card.children[3].textContent,/February 2026 · 2 of 3/);
 assert.match(historyCard(by,'Connections').children[0].textContent,/Only in the later/);
 const n=calls.length;
 await card.children[4].fire();
 assert.match(by('review-position').textContent,/Entry 6 of 8/);
 await historyCard(by,'Milestones').children[2].fire();
 assert.match(by('review-position').textContent,/Entry 1 of 8/);
 assert.equal(calls.length,n);
 by('earlier-month').value='2025-11';await by('earlier-month').fire('change');
 assert.match(historyCard(by,'Rest').children[0].textContent,/limited sample/);
 await card.children[4].fire();assert.match(by('review-position').textContent,/Entry 1 of 8/);
 by('earlier-month').value='2026-02';await by('earlier-month').fire('change');
 assert.match(by('history-message').textContent,/comes before/);
 assert.equal(by('history-body').children.length,0);
});
test('history protects an edited plan and discards private controls and links on lock',async t=>{
 const {by,window}=await historyFixture(t);
 const card=historyCard(by,'Rest');
 const plan=card.children.find(c=>c.textContent.startsWith('Plan a step'));
 const journey=card.children.at(-1);
 await plan.fire();assert.match(by('growth-question').textContent,/return to this topic/);
 by('growth-step').value='A private intention';
 window.confirm=()=>false;
 by('earlier-month').value='2025-11';await by('earlier-month').fire('change');
 assert.equal(by('earlier-month').value,'2025-12');
 await by('history-toggle').fire();
 assert.equal(by('growth-step').value,'A private intention');
 assert.equal(by('history-panel').hidden,false);
 let destination='';window.location={assign:url=>{destination=url;}};
 await journey.fire();assert.equal(destination,'');
 window.confirm=()=>true;await journey.fire();
 assert.equal(destination,'/wellbeing/member-hub.html#guided-journeys');
 assert.equal(by('history-body').children.length,0);
 assert.equal(by('earlier-month').children.length,0);
 assert.equal(by('growth-step').value,'');
 await plan.fire();assert.equal(by('growth-plan').hidden,true);
});
test('history within a selection excludes other months and never invents milestones',async t=>{
 const {by,write}=await libraryFixture(t);
 await write('Hidden','Hidden personal milestone','2025-01-01','small-victory');
 await write('Visible','I completed a walk','2025-02-01');
 by('library-search').value='Visible';await by('library-search').fire('input');
 await by('select-visible').fire();await by('print-journal').fire();await by('history-toggle').fire();
 assert.match(by('history-scope').textContent,/1 selected entry · 1 month/);
 assert.equal(by('history-periods').hidden,true);
 assert.match(historyCard(by,'Milestones').children[1].textContent,/Mark an entry/);
 await by('back-library').fire();assert.equal(by('history-scope').textContent,'');
 await by('review-history').fire();
 assert.match(by('history-scope').textContent,/2 selected entries/);
 assert.match(historyCard(by,'Milestones').children[1].textContent,/1 entry/);
});
test('history recognises completed check-ins and clears when the vault locks',async t=>{
 const {by,checkIn}=await progressFixture(t);
 await checkIn('started','2026-02-01','First walk');
 await checkIn('completed','2026-02-02','Second walk');
 await by('review-history').fire();
 const card=historyCard(by,'Milestones');
 assert.match(card.children[1].textContent,/1 entry/);
 await card.children[2].fire();assert.match(by('review-position').textContent,/Entry 3 of 3/);
 await by('lock-preview').fire();assert.equal(by('history-body').children.length,0);
 assert.equal(by('history-scope').textContent,'');
});
