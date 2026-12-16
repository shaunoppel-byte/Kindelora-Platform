import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {SCOPE,SCHEMA,READ,SEED,policyFrom,seedParameters,reserveAtomic,nextReservation} from '../ops/marketing-admission-preview/budget.mjs';
import {admissionFetch} from '../ops/marketing-admission-preview/handler.mjs';
import {reserveMarketingPoint} from '../functions/_lib/marketing-admission.mjs';
const base=Date.parse('2026-12-16T08:00:00.000Z');
const env={KIN_ADMISSION_ENVIRONMENT:'preview',KIN_ADMISSION_ENABLED:'true',KIN_ADMISSION_CAPACITY_VERIFIED:'true',KIN_ADMISSION_MINUTE_CAP:'5',KIN_ADMISSION_DAY_CAP:'12'};
const policy=policyFrom(env);
const req=(options={})=>new Request(options.url??'https://kin-marketing-admission.internal/v1/reserve',{method:options.method??'POST',headers:{'X-KIN-Admission-Protocol':'reserve-v1',...options.headers},...(options.body!==undefined?{body:options.body}:{})});
const storage=db=>({sql:{exec(q,...a){return {toArray:()=>db.prepare(q).all(...a)}}},transactionSync(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}});
function create(db,p=policy,now=base){db.exec(SCHEMA);db.prepare(SEED).run(...seedParameters(p,now));}
const reserve=(db,now=base,p=policy)=>reserveAtomic(storage(db),p,now);
const row=db=>db.prepare(READ).get();
if(!isMainThread){
 const db=new DatabaseSync(workerData.file);db.exec('PRAGMA busy_timeout=5000');
 try{parentPort.postMessage(Array.from({length:workerData.calls},()=>reserve(db,base,workerData.policy)));}finally{db.close();}
}else{
 test('configuration defaults off, preview only, explicit verified capacity and bounded canonical caps',()=>{
  assert.deepEqual(policy,{minuteCap:5,dayCap:12});
  for(const e of [{},{...env,KIN_ADMISSION_ENVIRONMENT:'production'},{...env,KIN_ADMISSION_ENABLED:'false'},{...env,KIN_ADMISSION_CAPACITY_VERIFIED:'false'},{...env,KIN_ADMISSION_MINUTE_CAP:'0'},{...env,KIN_ADMISSION_MINUTE_CAP:'21'},{...env,KIN_ADMISSION_DAY_CAP:'1001'},{...env,KIN_ADMISSION_DAY_CAP:'4'},{...env,KIN_ADMISSION_MINUTE_CAP:'05'},{...env,KIN_ADMISSION_DAY_CAP:'1e2'}])assert.equal(policyFrom(e),null);
 });
 test('missing state or table fails closed; schema creation alone never grants',()=>{
  const db=new DatabaseSync(':memory:');try{assert.equal(reserve(db),503);db.exec(SCHEMA);assert.equal(reserve(db),503);assert.equal(row(db),undefined);}finally{db.close();}
 });
 test('UTC minute and day boundaries, exact cap, no writes on denial, no refund',()=>{
  const db=new DatabaseSync(':memory:');try{create(db);
   assert.deepEqual(Array.from({length:5},()=>reserve(db)),[204,204,204,204,204]);
   const fixed=row(db);assert.equal(reserve(db,base+59_999),429);assert.deepEqual(row(db),fixed);
   assert.deepEqual(Array.from({length:5},()=>reserve(db,base+60_000)),[204,204,204,204,204]);
   assert.deepEqual(Array.from({length:3},()=>reserve(db,base+120_000)),[204,204,429]);
   assert.equal(reserve(db,base+180_000),429);
   const midnight=Date.parse('2026-12-17T00:00:00.000Z');assert.equal(reserve(db,midnight),204);assert.equal(row(db).day_count,1);assert.equal(row(db).minute_count,1);
   assert.equal(reserve(db,midnight-1),503);assert.equal(row(db).day_count,1);
  }finally{db.close();}
 });
 test('inconsistent state or policy and clock rollback cannot reset quota',()=>{
  const db=new DatabaseSync(':memory:');try{create(db);assert.equal(reserve(db,base+100),204);const fixed=row(db);
   assert.equal(reserve(db,base+99),503);assert.equal(reserve(db,base+100,{minuteCap:6,dayCap:12}),503);
   assert.equal(nextReservation({...fixed,minute_count:2,day_count:1},policy,base+100).status,503);
   assert.equal(nextReservation({...fixed,scope:'wrong'},policy,base+100).status,503);
   assert.equal(nextReservation({...fixed,utc_day:fixed.utc_day+1},policy,base+100).status,503);
   assert.deepEqual(row(db),fixed);
  }finally{db.close();}
 });
 test('commit failure or failed storage result never grants; transaction rollback preserves counter',()=>{
  const db=new DatabaseSync(':memory:');try{create(db);const original=row(db);
   const bad={...storage(db),transactionSync(fn){db.exec('BEGIN IMMEDIATE');try{fn();throw Error('synthetic commit failure');}finally{db.exec('ROLLBACK');}}};
   assert.equal(reserveAtomic(bad,policy,base),503);assert.deepEqual(row(db),original);assert.equal(reserve(db),204);
  }finally{db.close();}
 });
 test('eight independent SQLite connections contend for one global cap; restart persists',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'kin-budget-test-')),file=join(dir,'state.sqlite');const p={minuteCap:20,dayCap:100};
  try{
   let db=new DatabaseSync(file);create(db,p);db.close();
   const all=await Promise.all(Array.from({length:8},()=>new Promise((resolve,reject)=>{const w=new Worker(new URL(import.meta.url),{workerData:{file,calls:10,policy:p}});w.once('message',resolve);w.once('error',reject);w.once('exit',code=>{if(code)reject(Error('child exit '+code));});})));
   const verdicts=all.flat();assert.equal(verdicts.length,80);assert.equal(verdicts.filter(x=>x===204).length,20);assert.equal(verdicts.filter(x=>x===429).length,60);
   db=new DatabaseSync(file);try{assert.equal(row(db).day_count,20);assert.equal(row(db).minute_count,20);assert.equal(reserve(db,base,p),429);assert.equal(reserve(db,base+60_000,p),204);assert.equal(row(db).day_count,21);}finally{db.close();}
  }finally{rmSync(dir,{recursive:true,force:true});}
 });
 test('private handler rejects malformed and unverified requests before RPC',async()=>{
  let calls=0;const e={...env,KIN_ADMISSION_BUDGET:{getByName(){calls++;return {reserve:async()=>204}}}};
  for(const options of [{method:'GET'},{url:'https://other.invalid/v1/reserve'},{url:'https://kin-marketing-admission.internal/v1/reserve?x=1'},{headers:{Cookie:'x=y'}},{headers:{Authorization:'Bearer x'}},{headers:{Origin:'https://other.invalid'}},{headers:{Referer:'https://other.invalid'}},{headers:{'X-KIN-Admission-Protocol':'unknown'}},{body:'x'}])assert.ok([403,405].includes((await admissionFetch(req(options),e)).status));
  assert.equal((await admissionFetch(req(),{...e,KIN_ADMISSION_CAPACITY_VERIFIED:'false'})).status,503);assert.equal(calls,0);
 });
 test('exact Pages client → private handler → atomic budget contract; no request forwarded to RPC',async()=>{
  const db=new DatabaseSync(':memory:');try{create(db);let calls=0;
   const workerEnv={...env,KIN_ADMISSION_BUDGET:{getByName(name){assert.equal(name,SCOPE);return {reserve:async(...args)=>{assert.deepEqual(args,[]);calls++;return reserve(db);}}}}};
   const pagesEnv={KIN_MARKETING_ADMISSION_VERIFIED:'true',KIN_MARKETING_ADMISSION:{fetch:r=>admissionFetch(r,workerEnv)}};
   for(let i=0;i<5;i++)assert.equal(await reserveMarketingPoint(pagesEnv),204);
   assert.equal(await reserveMarketingPoint(pagesEnv),429);assert.equal(calls,6);assert.equal(row(db).day_count,5);
   const failure={...workerEnv,KIN_ADMISSION_BUDGET:{getByName(){throw Error();}}};
   assert.equal((await admissionFetch(req(),failure)).status,503);
   for(const invalid of [true,'204',null,200])assert.equal((await admissionFetch(req(),{...workerEnv,KIN_ADMISSION_BUDGET:{getByName(){return {reserve:async()=>invalid};}}})).status,503);
  }finally{db.close();}
 });
 test('example configuration is disabled, preview-only, no routes or public preview URLs',()=>{
  const c=JSON.parse(readFileSync(new URL('../ops/marketing-admission-preview/wrangler.preview.example.json',import.meta.url),'utf8'));
  assert.equal(c.workers_dev,false);assert.equal(c.preview_urls,false);assert.deepEqual(c.routes,[]);assert.equal(c.vars.KIN_ADMISSION_ENABLED,'false');assert.equal(c.vars.KIN_ADMISSION_CAPACITY_VERIFIED,'false');assert.equal(c.vars.KIN_ADMISSION_ENVIRONMENT,'preview');assert.equal(policyFrom(c.vars),null);
  assert.deepEqual(c.migrations[0].new_sqlite_classes,['MarketingAdmissionBudget']);assert.deepEqual(c.durable_objects.bindings,[{name:'KIN_ADMISSION_BUDGET',class_name:'MarketingAdmissionBudget'}]);
 });
}
