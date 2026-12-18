import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {getComplimentaryTrial,startComplimentaryTrial,endComplimentaryTrial,readComplimentaryTrialAccess,TRIAL_MS,TOTAL_LIMIT,DAILY_LIMIT,TERMS_VERSION} from '../functions/_lib/plus-complimentary-trial.mjs';
import {verifyMemberPlusAccess} from '../functions/_lib/plus-trial-member-access.mjs';
import {onRequestGet,onRequestPost} from '../functions/api/member/complimentary-trial.js';
import {hash} from '../functions/api/member/_auth.js';
const now=Date.parse('2026-12-17T12:00:00Z'),date=ms=>new Date(ms).toISOString(),authPepper='fixture-only-not-a-secret-0123456789abcdef';
const migration=readFileSync(new URL('../ops/complimentary-plus-trial-schema.sql',import.meta.url),'utf8');
function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE members(id TEXT PRIMARY KEY, email_normalized TEXT NOT NULL UNIQUE,email_verified_at TEXT,disabled_at TEXT);
 CREATE TABLE member_sessions(token_hash TEXT PRIMARY KEY,member_id TEXT,expires_at TEXT);
 CREATE TABLE plus_customers(id TEXT PRIMARY KEY,identity_subject TEXT);
 CREATE TABLE plus_subscriptions(customer_id TEXT,brand TEXT,status TEXT,current_period_end TEXT);
 CREATE TABLE plus_orders(customer_id TEXT,brand TEXT,status TEXT);
 CREATE TABLE plus_complimentary_grants(member_id TEXT,brand TEXT,revoked_at TEXT);
 CREATE TABLE plus_trial_reservations(member_id TEXT,brand TEXT);`);
 sql.exec(migration);
 const db={prepare(q){return {bind(...args){return wrap(q,args)},...wrap(q,[])}}};
 function wrap(q,args){
  // Native SQLite numbered and anonymous bindings use different conventions.
  const st=()=>sql.prepare(q);
  const call=(fn)=>{const s=st();return /\?\d/.test(q)?s[fn](Object.fromEntries(args.map((v,i)=>['?'+(i+1),v]))):s[fn](...args)};
  return {async first(){return call('get')||null;},async run(){const r=call('run');return {success:true,meta:{changes:Number(r.changes)}}},async all(){return {success:true,results:call('all')}}};
 }
 const env={DB:db,MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:authPepper,KINDELORA_COMPLIMENTARY_TRIAL_ENABLED:'true',KINDELORA_COMPLIMENTARY_TRIAL_DB_VERIFIED:'true',KINDELORA_COMPLIMENTARY_TRIAL_CLAIMS_ENABLED:'true',KINDELORA_WELLBEING_RELEASE_APPROVED:'true',PAYFAST_SANDBOX_DB:{}};
 const user=(i,verified=true,disabled=false)=>{const id='fixture-member-'+i;sql.prepare('INSERT INTO members VALUES (?,?,?,?)').run(id,id+'@example.invalid',verified?date(now-1000):null,disabled?date(now-1000):null);return {id,email_normalized:id+'@example.invalid'};};
 return {sql,db,env,user};
}
test('explicit start, exact 168 hours, no repeat or charge, expiry and paid precedence',async()=>{
 const {env,sql,user}=fixture(),u=user(1);
 assert.equal((await getComplimentaryTrial({env,nowMs:now})).state,'sign_in');
 assert.equal((await getComplimentaryTrial({env,user:u,nowMs:now})).state,'eligible');
 const activation=await Promise.all([startComplimentaryTrial({env,user:u,nowMs:now}),startComplimentaryTrial({env,user:u,nowMs:now})]);
 for(const a of activation)assert.deepEqual(a,{state:'active',expiresAtMs:now+TRIAL_MS});
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM plus_complimentary_trials').get().n,1);
 assert.equal((await readComplimentaryTrialAccess({env,verifiedMemberId:u.id,nowMs:now+TRIAL_MS-1})).entitled,true);
 assert.equal((await readComplimentaryTrialAccess({env,verifiedMemberId:u.id,nowMs:now+TRIAL_MS})).entitled,false);
 assert.equal((await verifyMemberPlusAccess({env,verifiedIdentitySubject:u.id,now:date(now)})).reason,'complimentary_trial');
 assert.equal((await startComplimentaryTrial({env,user:u,nowMs:now+TRIAL_MS})).state,'expired');
 for(const table of ['plus_customers','plus_orders','plus_subscriptions','plus_trial_reservations'])assert.equal(sql.prepare('SELECT COUNT(*) n FROM '+table).get().n,0);
 sql.prepare('INSERT INTO plus_customers VALUES (?,?)').run('c1',u.id);sql.prepare("INSERT INTO plus_subscriptions VALUES (?,'KIN','active',?)").run('c1',date(now+TRIAL_MS*2));
 assert.equal((await verifyMemberPlusAccess({env,verifiedIdentitySubject:u.id,now:date(now+TRIAL_MS)})).reason,'active');
});
test('early end immutable; disabled/unverified/test identity denied; rollback preserves paid access',async()=>{
 const {env,sql,user}=fixture(),u=user(1),other=user(2),unverified=user(3,false),disabled=user(4,true,true);
 await startComplimentaryTrial({env,user:u,nowMs:now});await startComplimentaryTrial({env,user:other,nowMs:now});
 assert.equal((await endComplimentaryTrial({env,user:u,nowMs:now+100})).state,'ended');
 assert.equal((await startComplimentaryTrial({env,user:u,nowMs:now+101})).state,'ended');
 assert.equal((await readComplimentaryTrialAccess({env,verifiedMemberId:u.id,nowMs:now+101})).entitled,false);
 assert.equal((await readComplimentaryTrialAccess({env,verifiedMemberId:other.id,nowMs:now+101})).entitled,true);
 assert.throws(()=>sql.prepare('UPDATE plus_complimentary_trials SET expires_ms=expires_ms+100 WHERE member_id=?').run(u.id));
 for(const x of [unverified,disabled,{id:'wellbeing-prod-qa-1'}])assert.notEqual((await startComplimentaryTrial({env,user:x,nowMs:now})).state,'active');
 const paused={...env,KINDELORA_COMPLIMENTARY_TRIAL_CLAIMS_ENABLED:'false'};
 assert.equal((await readComplimentaryTrialAccess({env:paused,verifiedMemberId:other.id,nowMs:now+101})).entitled,true);
 assert.equal((await getComplimentaryTrial({env:paused,nowMs:now+101})).state,'unavailable');
 const off={...env,KINDELORA_COMPLIMENTARY_TRIAL_ENABLED:'false'};
 assert.equal((await readComplimentaryTrialAccess({env:off,verifiedMemberId:other.id,nowMs:now+101})).entitled,false);
 sql.prepare('INSERT INTO plus_customers VALUES (?,?)').run('c2',other.id);sql.prepare("INSERT INTO plus_subscriptions VALUES (?,'KIN','active',?)").run('c2',date(now+TRIAL_MS*2));
 assert.equal((await verifyMemberPlusAccess({env:off,verifiedIdentitySubject:other.id,now:date(now)})).entitled,true);
 sql.prepare('DELETE FROM members WHERE id=?').run(u.id);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM plus_complimentary_trials WHERE member_id=?').get(u.id).n,0);
});
test('ineligible histories, atomic pilot caps',async()=>{
 const {env,sql,user}=fixture(),us=[user(100),user(101),user(102),user(103)];
 sql.prepare("INSERT INTO plus_complimentary_grants VALUES (?,'KIN',NULL)").run(us[0].id);
 sql.prepare("INSERT INTO plus_trial_reservations VALUES (?,'KIN')").run(us[1].id);
 sql.prepare("INSERT INTO plus_customers VALUES (?,?)").run('c3',us[2].id);
 sql.prepare("INSERT INTO plus_subscriptions VALUES (?,'KIN','cancelled',?)").run('c3',date(now-1000));
 sql.prepare("INSERT INTO plus_customers VALUES (?,?)").run('c4',us[3].id);
 sql.prepare("INSERT INTO plus_orders VALUES (?,'KIN','pending')").run('c4');
 for(const u of us)assert.equal((await startComplimentaryTrial({env,user:u,nowMs:now})).state,'not_eligible');
 for(let i=0;i<TOTAL_LIMIT/DAILY_LIMIT;i++){
  const results=await Promise.all(Array.from({length:DAILY_LIMIT+2},(_,j)=>startComplimentaryTrial({env,user:user(i*10+j),nowMs:now+i*86400001})));
  assert.equal(results.filter(r=>r.state==='active').length,DAILY_LIMIT);
 }
 assert.equal((await getComplimentaryTrial({env,nowMs:now+10*86400000})).state,'unavailable');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM plus_complimentary_trials').get().n,TOTAL_LIMIT);
});
test('missing schema, wrong DB and release flags fail closed with no paid regression',async()=>{
 const {env,sql,user}=fixture(),u=user(1);
 sql.exec('DROP TABLE plus_complimentary_trials');
 assert.equal((await getComplimentaryTrial({env,user:u,nowMs:now})).state,'unavailable');
 assert.equal((await startComplimentaryTrial({env,user:u,nowMs:now})).state,'unavailable');
 assert.equal((await getComplimentaryTrial({env:{...env,PAYFAST_SANDBOX_DB:env.DB},user:u,nowMs:now})).state,'unavailable');
 assert.equal((await getComplimentaryTrial({env:{...env,KINDELORA_COMPLIMENTARY_TRIAL_DB_VERIFIED:'false'},user:u,nowMs:now})).state,'unavailable');
 assert.equal((await verifyMemberPlusAccess({env,verifiedIdentitySubject:u.id,now:date(now)})).entitled,false);
});
test('actual route enforces signed-in identity, origin, consent, body size and no-store',async()=>{
 const {env,sql,user}=fixture(),u=user(1),v=user(2);
 const token='f'.repeat(64),origin='https://kindelora.pages.dev',url=origin+'/api/member/complimentary-trial';
 sql.prepare('INSERT INTO member_sessions VALUES (?,?,?)').run(await hash(token+authPepper),u.id,date(Date.now()+100000));
 const get=async cookie=>onRequestGet({env,request:new Request(url,{headers:cookie?{cookie}:{}})});
 const post=(body,over={})=>onRequestPost({env,request:new Request(url,{method:'POST',headers:{origin,cookie:'kindelora_session='+token,'content-type':'application/json',...over},body:JSON.stringify(body)})});
 const body={action:'start',expectedMemberId:u.id,termsVersion:TERMS_VERSION,confirmed:true};
 assert.equal((await (await get()).json()).state,'sign_in');
 assert.equal((await (await get('kindelora_session='+token)).json()).state,'eligible');
 assert.equal((await post(body,{origin:'https://example.invalid'})).status,403);
 assert.equal((await post(body,{cookie:''})).status,401);
 assert.equal((await post({...body,expectedMemberId:v.id})).status,409);
 assert.equal((await post({...body,confirmed:false})).status,400);
 assert.equal((await post({...body,plan:'annual'})).status,400);
 assert.equal((await post({...body,expectedMemberId:'x'.repeat(2000)})).status,400);
 const result=await post(body);assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'private, no-store');assert.equal((await result.json()).state,'active');
 assert.equal((await post({...body,action:'end'})).status,200);
 assert.equal((await (await get('kindelora_session='+token)).json()).state,'ended');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM plus_complimentary_trials').get().n,1);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM plus_orders').get().n,0);
});

test('one claim per normalized verified email while account is retained; obsolete checkout flag cannot block the card-free trial',async()=>{
 const {env,sql,user}=fixture(),u=user(1);
 assert.throws(()=>sql.prepare('INSERT INTO members VALUES (?,?,?,?)').run('another-member',u.email_normalized,date(now),null));
 const legacyFlag={...env,KINDELORA_LIVE_TRIAL_CHECKOUT_RELEASE_APPROVED:'true'};
 assert.equal((await startComplimentaryTrial({env:legacyFlag,user:u,nowMs:now})).state,'active');
 assert.equal((await startComplimentaryTrial({env:legacyFlag,user:u,nowMs:now+TRIAL_MS})).state,'expired');
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM plus_complimentary_trials').get().n,1);
});

test('old customer trial checkout cannot access any environment or issue new payment instructions',async()=>{
 const {onRequestGet,onRequestPost}=await import('../functions/api/member/trial-live-checkout.js');
 const env=new Proxy({}, {get(){throw Error('retired trial must not inspect env')}});
 const url='https://kindelora.pages.dev/api/member/trial-live-checkout';
 const available=await onRequestGet({env,request:new Request(url)});
 assert.deepEqual(await available.json(),{ok:true,trialAvailable:false,immediateOptionUnchanged:true});
 for(const action of ['quote','notice','verify-notice','confirm-receipt','start','resume']){
  const response=await onRequestPost({env,request:new Request(url,{method:'POST',body:JSON.stringify({action})})});
  assert.equal(response.status,410);
  assert.equal(response.headers.get('Cache-Control'),'private, no-store');
  assert.deepEqual(await response.json(),{ok:false,reason:'trial_checkout_retired',environment:'live',grantEntitlement:false});
 }
});
