// Local synthetic migration contract only; never connects to Cloudflare or production.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {hash} from '../../functions/api/member/_auth.js';
import {verifyPlusEntitlement} from '../../functions/_lib/plus-entitlement.js';
import {createSourceAuthority,sourceReferenceSchema} from './source-authority.mjs';
import {createVaultSessions,sessionSchema} from './vault-session.mjs';
import {proof} from './handoff.mjs';
const schema=name=>readFileSync(new URL(`./phase2a-staging-${name}.sql`,import.meta.url),'utf8');
const sqlText=s=>s.split('\n').filter(l=>!l.startsWith('--')).join('\n').trim();
const sourceOrigin='https://member.example.invalid',audience='https://vault.example.invalid',subject='fictional-member',token='a'.repeat(64),verifier='b'.repeat(64);
function wrap(sql){return {prepare:q=>({bind:(...args)=>{const a=/\?[1-9]/.test(q)?[Object.fromEntries(args.map((x,i)=>['?'+(i+1),x]))]:args;return {first:async()=>sql.prepare(q).get(...a)??null,run:async()=>({success:true,meta:{changes:Number(sql.prepare(q).run(...a).changes)}})};}})};}
async function fixture(t){
 const dbs=Object.fromEntries(['member','reference','vault'].map(n=>[n,new DatabaseSync(':memory:')]));
 t.after(()=>Object.values(dbs).forEach(db=>db.close()));
 for(const [name,db] of Object.entries(dbs)){db.exec('PRAGMA foreign_keys=ON');db.exec(schema(name));}
 const clock=Date.now(),now=new Date(clock).toISOString(),expiry=new Date(clock+900000).toISOString();
 const env={DB:wrap(dbs.member),MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'fictional-local-only-pepper-0000000000'};
 const digest=await hash(token+env.MEMBER_AUTH_PEPPER);
 dbs.member.prepare('INSERT INTO members VALUES(?,?,?,?)').run(subject,'fictional@example.invalid',now,null);
 dbs.member.prepare('INSERT INTO member_sessions VALUES(?,?,?)').run(digest,subject,expiry);
 dbs.member.prepare('INSERT INTO plus_customers VALUES(?,?)').run('customer-test',subject);
 dbs.member.prepare('INSERT INTO plus_subscriptions VALUES(?,?,?,?)').run('customer-test','KIN','active',expiry);
 const source=createSourceAuthority({env,referenceDb:wrap(dbs.reference),sourceOrigin,now:()=>clock,enabled:true});
 const sessions=createVaultSessions({db:wrap(dbs.vault),audience,verifySourceSession:source.verifySourceSession,now:()=>clock,enabled:true});
 const request=new Request(sourceOrigin+'/api/member/reflect-handoff',{method:'POST',headers:{origin:sourceOrigin,cookie:'kindelora_session='+token}});
 const ref=()=>source.sourceReference({request,env,subject});
 const issue=async()=>sessions.issue({subject,sourceRef:await ref(),challenge:await proof(verifier),origin:audience});
 const redeem=code=>sessions.redeem({code,verifier,origin:audience});
 const auth=bearer=>sessions.authenticate({token:bearer,origin:audience});
 return {dbs,env,digest,now,issue,redeem,auth,access:()=>verifyPlusEntitlement({db:env.DB,verifiedIdentitySubject:subject,now})};
}
test('all three migration inventories are distinct; runtime schemas match scripts',async t=>{const f=await fixture(t);assert.equal(sqlText(schema('reference')),sourceReferenceSchema.trim());assert.ok(sqlText(schema('vault')).endsWith(sessionSchema.trim()));const expected={member:['member_sessions','members','plus_complimentary_grants','plus_customers','plus_subscriptions'],reference:['reflect_source_ref'],vault:['reflect_entry','reflect_handoff_v2','reflect_session','reflect_vault']};for(const [n,db] of Object.entries(f.dbs)){assert.deepEqual(db.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all().map(r=>r.name),expected[n]);assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);}});
test('real source session maps through all three migrated databases; raw credentials stay out of reference/vault',async t=>{const f=await fixture(t);assert.equal((await f.access()).entitled,true);const code=await f.issue(),s=await f.redeem(code);assert.equal((await f.auth(s.token)).id,subject);const ref=f.dbs.reference.prepare('SELECT * FROM reflect_source_ref').get(),row=f.dbs.vault.prepare('SELECT * FROM reflect_session').get();assert.equal(ref.session_hash,f.digest);assert.notEqual(row.source_ref,ref.ref_hash);assert.equal(row.token_hash,await proof(s.token));assert.ok(!JSON.stringify(ref).includes(token));assert.ok(!JSON.stringify(row).includes(token));assert.ok(!JSON.stringify(row).includes(f.digest));assert.ok(!JSON.stringify(row).includes(s.token));await assert.rejects(f.redeem(code));});
test('source session revocation invalidates existing vault session and unredeemed exchange',async t=>{const f=await fixture(t),s=await f.redeem(await f.issue()),pending=await f.issue();f.dbs.member.exec('DELETE FROM member_sessions');assert.equal(await f.auth(s.token),null);await assert.rejects(f.redeem(pending));await assert.rejects(f.issue());});
test('actual entitlement expires independently of existing authenticated session',async t=>{const f=await fixture(t),s=await f.redeem(await f.issue());f.dbs.member.prepare("UPDATE plus_subscriptions SET status='cancelled',current_period_end=?").run(f.now);assert.equal((await f.access()).entitled,false);assert.equal((await f.auth(s.token)).id,subject);});
