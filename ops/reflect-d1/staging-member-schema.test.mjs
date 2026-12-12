import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {member,hash} from '../../functions/api/member/_auth.js';
import {verifyPlusEntitlement} from '../../functions/_lib/plus-entitlement.js';
const schema=readFileSync(new URL('./phase2a-staging-member.sql',import.meta.url),'utf8');
async function fixture(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());sql.exec('PRAGMA foreign_keys=ON');sql.exec(schema);
 const db={prepare:q=>({bind:(...args)=>({first:async()=>sql.prepare(q).get(...(/\?[1-9]/.test(q)?[Object.fromEntries(args.map((x,i)=>['?'+(i+1),x]))]:args))??null})})};
 const now=new Date().toISOString(),future=new Date(Date.now()+600000).toISOString(),pepper='fictional-local-only-pepper-0000000000',token='a'.repeat(64),env={DB:db,MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:pepper};
 sql.prepare('INSERT INTO members VALUES(?,?,?,?)').run('alice-test','alice@example.invalid',now,null);
 sql.prepare('INSERT INTO member_sessions VALUES(?,?,?)').run(await hash(token+pepper),'alice-test',future);
 sql.prepare('INSERT INTO plus_customers VALUES(?,?)').run('customer-test','alice-test');
 const request=new Request('https://member.example.invalid/api/member/reflect-handoff',{method:'POST',headers:{cookie:'kindelora_session='+token}});
 return {sql,now,future,auth:()=>member(request,env),access:()=>verifyPlusEntitlement({db,verifiedIdentitySubject:'alice-test',now}),subscribe:(status,end)=>sql.prepare('INSERT INTO plus_subscriptions VALUES(?,?,?,?)').run('customer-test','KIN',status,end)};
}
test('schema creates only five fixture tables, integrity and foreign keys valid',async t=>{const f=await fixture(t);assert.deepEqual(f.sql.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all().map(r=>r.name),['member_sessions','members','plus_complimentary_grants','plus_customers','plus_subscriptions']);assert.equal(f.sql.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(f.sql.prepare('PRAGMA foreign_key_check').all().length,0);});
test('actual member authentication accepts fictional verified session and rejects revoked session',async t=>{const f=await fixture(t);assert.equal((await f.auth()).id,'alice-test');f.sql.exec('DELETE FROM member_sessions');assert.equal(await f.auth(),null);});
test('actual member authentication denies disabled and unverified member',async t=>{const f=await fixture(t);f.sql.prepare('UPDATE members SET disabled_at=?').run(f.now);assert.equal(await f.auth(),null);f.sql.exec('UPDATE members SET disabled_at=NULL,email_verified_at=NULL');assert.equal(await f.auth(),null);});
test('actual PLUS policy accepts active and cancelled in-period, denies expired cancellation',async t=>{const f=await fixture(t);assert.equal((await f.access()).entitled,false);f.subscribe('active',f.future);assert.equal((await f.access()).entitled,true);f.sql.exec("UPDATE plus_subscriptions SET status='cancelled'");assert.equal((await f.access()).entitled,true);f.sql.prepare('UPDATE plus_subscriptions SET current_period_end=?').run(f.now);assert.equal((await f.access()).entitled,false);});
test('actual complimentary access accepts valid grant and denies revoked grant',async t=>{const f=await fixture(t);f.sql.exec("INSERT INTO plus_complimentary_grants VALUES('alice-test','KIN',NULL)");assert.equal((await f.access()).entitled,true);f.sql.prepare('UPDATE plus_complimentary_grants SET revoked_at=?').run(f.now);assert.equal((await f.access()).entitled,false);});
test('reject non-fictional email domain, malformed session hash and orphan references',async t=>{const f=await fixture(t);assert.throws(()=>f.sql.exec("INSERT INTO members VALUES('bob','bob@example.com',NULL,NULL)"));assert.throws(()=>f.sql.exec("INSERT INTO member_sessions VALUES('bad','alice-test','2026-01-01')"));assert.throws(()=>f.sql.prepare('INSERT INTO member_sessions VALUES(?,?,?)').run('b'.repeat(64),'missing',f.future));assert.throws(()=>f.sql.exec("INSERT INTO plus_subscriptions VALUES('missing','KIN','active','2026-01-01')"));});
