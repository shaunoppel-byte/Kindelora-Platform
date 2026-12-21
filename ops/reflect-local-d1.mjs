import {windowBatches} from '../ops/reflect-preview-window.mjs';
import {buildBatch} from './reflect-preview-batch.mjs';
import {inventorySQL,compareInventory,previewSchemaReady} from '../functions/_lib/reflect-preview-schema.mjs';
import {onRequestPost as claimPass} from '../functions/api/member/complimentary-trial.js';
// Synthetic, disposable workerd D1. No remote bindings, network requests or deployment.
import {getPlatformProxy} from 'wrangler';
import {mkdtemp,writeFile,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {memberSchema,fixtureMember,memberSession} from './reflect-session-fixture.mjs';
import {random} from '../functions/api/member/_auth.js';
import {onRequestPut as create,onRequestDelete as removeVault} from '../functions/api/reflect/vault.js';
import {onRequestPost as save,onRequestDelete as removeEntry} from '../functions/api/reflect/entries.js';
import {onRequestPost as read} from '../functions/api/reflect/read.js';
import {startComplimentaryTrial,endComplimentaryTrial} from '../functions/_lib/plus-complimentary-trial.mjs';

const root=await mkdtemp(join(tmpdir(),'reflect-local-'));
const configPath=join(root,'wrangler.json');
let proxy;
try{
 await writeFile(configPath,JSON.stringify({
  name:'reflect-isolated-local-test',compatibility_date:'2026-01-01',
  d1_databases:[{binding:'DB',database_name:'reflect-local-test',database_id:'00000000-0000-4000-8000-000000000002',remote:false}]
 }));
 proxy=await getPlatformProxy({configPath,persist:false,remoteBindings:false});
 const DB=proxy.env.DB;
 const env={DB,MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:random(),PAYFAST_SANDBOX_DB:{},
  KINDELORA_COMPLIMENTARY_TRIAL_ENABLED:'true',KINDELORA_COMPLIMENTARY_TRIAL_DB_VERIFIED:'true',
  KINDELORA_COMPLIMENTARY_TRIAL_CLAIMS_ENABLED:'true',KINDELORA_WELLBEING_RELEASE_APPROVED:'true'};
 const base=memberSchema+` CREATE TABLE plus_customers(id TEXT PRIMARY KEY,identity_subject TEXT);
 CREATE TABLE plus_subscriptions(customer_id TEXT,brand TEXT,status TEXT,current_period_end TEXT);
 CREATE TABLE plus_orders(customer_id TEXT,brand TEXT,status TEXT);`;
 async function apply(ddl){
  const statements=JSON.parse(execFileSync('python3',['-c',`import json,sqlite3,sys
buf=""; out=[]
for line in sys.stdin:
 buf+=line
 if sqlite3.complete_statement(buf):
  out.append(buf);buf=""
assert not buf.strip()
print(json.dumps(out))`],{input:ddl,encoding:'utf8'}));
  for(const sql of statements)assert.equal((await DB.prepare(sql).run()).success,true);
 }
 await apply(base);
 await apply(await readFile(new URL('./complimentary-plus-trial-schema.sql',import.meta.url),'utf8'));
 const migration=await readFile(new URL('../migrations/20261219_reflect_phase2a.sql',import.meta.url),'utf8');
 await apply(migration);
 await apply(await readFile(new URL('./reflect-preview-permit.sql',import.meta.url),'utf8'));
 const metadata=async()=> (await DB.prepare(inventorySQL).all()).results;
 const priorInventory=await metadata();
 const batch=await buildBatch(priorInventory);
 assert.equal(batch.length,10);
 const prepareBatch=()=>batch.map(({sql,params})=>params.length?DB.prepare(sql).bind(...params):DB.prepare(sql));
 const interrupted=prepareBatch();
 interrupted.splice(-1,0,DB.prepare('INSERT INTO reflect_preview_schema_guard VALUES(0)'));
 await assert.rejects(()=>DB.batch(interrupted));
 assert.deepEqual(await metadata(),priorInventory);
 assert.equal(await DB.prepare("SELECT name FROM sqlite_schema WHERE name='reflect_preview_schema_guard'").first(),null);
 assert.equal((await DB.batch(prepareBatch())).every(r=>r.success),true);
 assert.equal(await previewSchemaReady(DB),true);
 assert.deepEqual(await buildBatch(await metadata()),[]);
 console.log('PASS atomic preview repair, forced rollback and empty replay');
 // Rehearse the operator batches with disposable fixtures before normal journeys.
 const pair=['preview-local-one','preview-local-two'];
 for(const id of pair)await DB.prepare("INSERT INTO members(id,email_normalized,password_salt,password_hash,email_verified_at) VALUES(?,?,'invalid','invalid',CURRENT_TIMESTAMP)").bind(id,id+'@example.invalid').run();
 const issuedMs=Date.now()-2500;
 const windowPlan=windowBatches({origin:'https://1234abcd.kindelora.pages.dev',memberIds:pair,issued:issuedMs,expires:issuedMs+600000});
 const executeWindow=steps=>DB.batch(steps.map(({sql,params})=>params.length?DB.prepare(sql).bind(...params):DB.prepare(sql)));
 const windowAudit=await readFile(new URL('./reflect-preview-check.sql',import.meta.url),'utf8');
 const interruptedWindow=windowPlan.open.slice();
 interruptedWindow.splice(-3,1);
 await assert.rejects(()=>executeWindow(interruptedWindow));
 assert.equal((await DB.prepare(windowAudit).first()).enrolled,0);
 await executeWindow(windowPlan.open);
 assert.equal((await DB.prepare(windowAudit).first()).eligible_accounts,2);
 await assert.rejects(()=>executeWindow(windowPlan.open));
 for(const id of pair)await DB.prepare("INSERT INTO member_sessions(token_hash,member_id,expires_at) VALUES(?,?,datetime('now','+1 hour'))").bind(random(),id).run();
 await executeWindow(windowPlan.close);
 await assert.rejects(()=>executeWindow(windowPlan.open));
 assert.equal((await DB.prepare(windowAudit).first()).enrolled,0);
 assert.equal((await DB.prepare('SELECT count(*) n FROM member_sessions').first()).n,0);
 for(const id of pair)await DB.prepare('DELETE FROM members WHERE id=?').bind(id).run();
 console.log('PASS preview pair enrollment, rollback, duplicate denial and session withdrawal');
 for(const path of ['./founder-plus-schema.sql','./plus-trial-schema.sql']){
  const ddl=await readFile(new URL(path,import.meta.url),'utf8');
  await apply(ddl);await apply(ddl);
 }

 const origin='https://kindelora.pages.dev';
 async function session(id,site=origin,bindings=env){
  const account=await fixtureMember(bindings,id);
  const issued=await memberSession(bindings,site,account);
  if(site===origin)assert.equal((await startComplimentaryTrial({env,user:{id}})).state,'active');
  let vaultId;
  const call=async (handler,method,payload,target,extra={})=>{
   const scoped=handler===save||handler===removeEntry||target==='entries';
   const headers={...(scoped?{'x-reflect-vault':vaultId}:{}),...extra,origin:site,cookie:issued.cookie,'content-type':'application/json'};
   if(target)headers['x-reflect-read']=target;
   const path=handler===read?'read':handler===create||handler===removeVault?'vault':'entries';
   // Exercise hosted-style empty streams through the same D1 journeys.
   const request=new Request(site+'/api/reflect/'+path,{method,headers,...(target?
    {body:new ReadableStream({start(controller){controller.close()}}),duplex:'half'}:
    {body:JSON.stringify(payload)})});
   const result=await handler({env:bindings,request});
   assert.match(result.headers.get('cache-control'),/no-store/);
   const data=await result.json();
   if(handler===create&&result.status===200)vaultId=data.vaultId;
   return {status:result.status,data};
  };
  call.logout=issued.close;
  call.claim=()=>claimPass({env:bindings,request:new Request(site+'/api/member/complimentary-trial',{
   method:'POST',headers:{origin:site,'sec-fetch-site':'same-origin',cookie:issued.cookie,'content-type':'application/json'},
   body:JSON.stringify({action:'start',confirmed:true,expectedMemberId:id,termsVersion:'kin-card-free-trial-v1'})
  })});
  return call;
 }
 const a=await session('local-member-one'),b=await session('local-member-two');
 const vault={wrappedKey:'ab'.repeat(48),salt:random(),iv:random().slice(0,24),kdfIterations:250000};
 const item={entryId:'reflect-'+random().slice(0,32),revision:1,iv:random().slice(0,24),ciphertext:'ef'.repeat(40)};
 const list=who=>who(read,'POST',undefined,'entries');
 // A migrated DB and a real synthetic session must not activate production.
 delete env.REFLECT_JOURNAL_RELEASE_APPROVED;
 assert.equal((await a(read,'POST',undefined,'vault')).status,403);
 assert.equal((await a(create,'PUT',vault)).status,403);
 assert.equal((await DB.prepare('SELECT count(*) n FROM reflect_vaults').first()).n,0);
 env.REFLECT_JOURNAL_RELEASE_APPROVED='true';
 assert.equal((await a(read,'POST',undefined,'vault')).status,200);
 console.log('PASS REFLECT schema installed with production access closed by default');
 const race=async(action,values)=>{
  const results=await Promise.all(values.map(action));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  return values[results.findIndex(r=>r.status===200)];
 };
 const winner=await race(body=>a(create,'PUT',body),[vault,{...vault,wrappedKey:'cd'.repeat(48)}]);
 assert.equal((await a(read,'POST',undefined,'vault')).data.wrappedKey,winner.wrappedKey);
 assert.equal((await b(create,'PUT',vault)).status,200);
 const other={'x-reflect-vault':(await b(read,'POST',undefined,'vault')).data.vaultId};
 assert.equal((await a(save,'POST',item,undefined,other)).status,409);
 assert.equal((await a(save,'POST',item)).status,200);
 assert.equal((await a(read,'POST',undefined,'entries',other)).status,409);
 assert.equal((await a(removeEntry,'DELETE',{entryId:item.entryId,revision:1},undefined,other)).status,409);
 console.log('PASS REFLECT local D1 cross-vault read, save and deletion rejected');
 assert.equal((await list(b)).data.entries.length,0);
 assert.equal((await b(save,'POST',item)).status,200);
 const edit=await race(body=>a(save,'POST',body),['11','22'].map(x=>({...item,revision:2,iv:random().slice(0,24),ciphertext:x.repeat(40)})));
 await apply(migration);
 const stored=(await list(a)).data.entries;
 assert.equal(stored.length,1);
 assert.equal(stored[0].ciphertext,edit.ciphertext);
 assert.equal((await list(b)).data.entries[0].revision,1);
 assert.equal((await a(save,'POST',{...item,revision:4})).status,409);
 const original={entryId:item.entryId,revision:1};
 assert.equal((await a(removeEntry,'DELETE',original)).status,409);
 assert.equal((await list(a)).data.entries[0].ciphertext,edit.ciphertext);
 assert.equal((await b(removeEntry,'DELETE',original)).status,200);
 assert.equal((await b(removeEntry,'DELETE',original)).status,409);
 assert.equal((await b(save,'POST',edit)).status,409);
 assert.equal((await endComplimentaryTrial({env,user:{id:'local-member-one'}})).state,'ended');
 assert.equal((await list(a)).data.readOnly,true);
 assert.equal((await a(save,'POST',{...item,revision:3})).status,401);
 const preview=(await a(read,'POST',undefined,'vault',{'x-reflect-delete-preview':'1'})).data;
 assert.equal(preview.count,1);
 const approval={'x-reflect-delete-confirmation':preview.confirmation};
 assert.equal((await a(removeVault,'DELETE')).status,428);
 assert.equal((await b(removeVault,'DELETE',undefined,undefined,approval)).status,409);
 await DB.prepare("CREATE TRIGGER stop_test_delete BEFORE DELETE ON reflect_entries BEGIN SELECT RAISE(ABORT,'rollback test'); END;").run();
 assert.equal((await a(removeVault,'DELETE',undefined,undefined,approval)).status,503);
 assert.equal((await list(a)).data.entries.length,1);
 await DB.prepare('DROP TRIGGER stop_test_delete').run();
 assert.equal((await a(removeVault,'DELETE',undefined,undefined,approval)).status,200);
 assert.equal((await DB.prepare('SELECT count(*) n FROM reflect_entries').first()).n,0);
 assert.equal((await b(read,'POST',undefined,'vault')).data.available,true);
 // Exercise preview permission and revocation using real local D1 foreign keys.
 const host='https://1234abcd.kindelora.pages.dev';
 const isolated={...env,REFLECT_PREVIEW_MODE:'synthetic-only',REFLECT_PREVIEW_TRIAL_MODE:'synthetic-only'};
 delete isolated.PAYFAST_SANDBOX_DB;
 const id='local-preview-one',previewUser=await session(id,host,isolated);
 const permitDDL=await readFile(new URL('./reflect-preview-permit.sql',import.meta.url),'utf8');
 await apply(permitDDL);
 const audit=async()=>DB.prepare(await readFile(new URL('./reflect-release-check.sql',import.meta.url),'utf8')).first();
 const schema=await compareInventory((await DB.prepare(inventorySQL).all()).results);
 assert.deepEqual(schema,{exact:true,missing:[],changed:[],unexpected:0});
 await DB.prepare('DROP TRIGGER plus_trial_no_delete').run();
 await DB.prepare('CREATE TRIGGER plus_trial_no_delete BEFORE DELETE ON plus_trial_reservations BEGIN SELECT 1; END').run();
 assert.equal(await previewSchemaReady(DB),false);
 await DB.prepare('DROP TRIGGER plus_trial_no_delete').run();
 await apply(await readFile(new URL('./plus-trial-schema.sql',import.meta.url),'utf8'));
 assert.equal(await previewSchemaReady(DB),true);
 console.log('PASS local D1 exact preview definitions, altered trigger denial and recovery');
 const unapproved=await audit();
 assert.equal(unapproved.missing_trial_objects,0);
 assert.equal(unapproved.sessions_outside_roster,3);
 // Model a settled permit: both aggregate checks intentionally exclude the first partial second.
 const grant=()=>DB.prepare('INSERT INTO reflect_preview_permit VALUES(1,?,?,?)').bind(host,Date.now()-2000,Date.now()+300000).run();
 const enroll=()=>DB.prepare('INSERT INTO reflect_preview_accounts SELECT ?,origin,issued_ms,expires_ms FROM reflect_preview_permit').bind(id).run();
 assert.equal((await previewUser(create,'PUT',vault)).status,403);
 await grant();
 assert.equal((await previewUser(create,'PUT',vault)).status,401);
 assert.equal((await previewUser.claim()).status,403);
 await enroll();
 await apply(permitDDL);
 const activated=await (await previewUser.claim()).json();
 assert.equal(activated.state,'active');
 assert.equal((await (await previewUser.claim()).json()).expiresAtMs,activated.expiresAtMs);
 assert.equal((await DB.prepare('SELECT count(*) n FROM plus_trial_reservations').first()).n,0);
 assert.equal((await DB.prepare('SELECT count(*) n FROM plus_complimentary_grants').first()).n,0);
 console.log('PASS REFLECT local D1 approved preview trial route and exact eligibility schemas');
 assert.equal((await previewUser(create,'PUT',vault)).status,200);
 assert.equal((await previewUser(save,'POST',item)).status,200);
 const readiness=await readFile(new URL('./reflect-preview-check.sql',import.meta.url),'utf8');
 assert.equal((await DB.prepare(readiness).first()).enrolled,1);
 assert.equal((await audit()).sessions_outside_roster,2);
 const before=(await previewUser(read,'POST',undefined,'vault',{'x-reflect-delete-preview':'1'})).data;
 await DB.prepare('DELETE FROM reflect_preview_permit').run();
 assert.equal((await DB.prepare('SELECT count(*) n FROM reflect_preview_accounts').first()).n,0);
 assert.equal((await list(previewUser)).status,403);
 assert.equal((await DB.prepare(readiness).first()).enrolled,0);
 await grant();
 assert.equal((await previewUser.claim()).status,403);
 assert.equal((await list(previewUser)).status,401);
 assert.equal((await previewUser(save,'POST',{...item,revision:2})).status,401);
 assert.equal((await previewUser(removeEntry,'DELETE',original)).status,401);
 assert.equal((await previewUser(removeVault,'DELETE',undefined,undefined,{'x-reflect-delete-confirmation':before.confirmation})).status,401);
 await enroll();
 assert.equal((await list(previewUser)).data.entries[0].revision,1);
 await DB.prepare('DELETE FROM members WHERE id=?').bind(id).run();
 for(const table of ['reflect_preview_accounts','reflect_vaults','reflect_entries']){
  assert.equal((await DB.prepare('SELECT count(*) n FROM '+table+' WHERE member_id=?').bind(id).first()).n,0);
 }
 assert.equal((await b(read,'POST',undefined,'vault')).data.available,true);
 console.log('PASS REFLECT local D1 preview withdrawal, renewal isolation and account cleanup');
 await b.logout();
 assert.equal((await list(b)).status,401);
 assert.equal((await DB.prepare('SELECT count(*) n FROM member_sessions').first()).n,1);
 await a.logout();
 assert.equal((await DB.prepare('SELECT count(*) n FROM member_sessions').first()).n,0);
 const cleanup=await audit();
 assert.equal(cleanup.sessions_outside_roster,0);
 assert.equal(cleanup.login_limits,0);
 await DB.prepare('DELETE FROM reflect_preview_permit').run();
 await DB.prepare('DELETE FROM members').run();
 assert.ok(Object.values(await audit()).every(value=>value===0));
 console.log('PASS REFLECT local D1 member login, isolated logout, session cleanup');
 assert.equal((await list(b)).status,401);
 for(const table of ['plus_orders','plus_subscriptions','plus_trial_reservations']){
  assert.equal((await DB.prepare('SELECT count(*) n FROM '+table).first()).n,0);
 }
 console.log('PASS REFLECT local D1: migration replay, isolated owners, concurrent setup and edits, expiry, rollback, deletion and revocation');
}finally{
 try{await proxy?.dispose();}finally{await rm(root,{recursive:true,force:true});}
}
