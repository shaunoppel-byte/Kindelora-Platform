import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {webcrypto as c} from "node:crypto";
import {createIntegratedVault as make} from "./reflect-integrated-vault.mjs";
import {createDurableVaultStore as makeStore} from "./reflect-durable-vault-store.mjs";
import {createSyntheticJournalClient as makeJournal} from "./reflect-journal-client.mjs";
import {provisionRecovery as provision,recoverVaultKey as recover} from "./reflect-key-recovery.mjs";
import {seal,open} from "./reflect-vault-envelope.mjs";
import {start,transition} from "./reflect-review-prototype.mjs";
import {buildSyntheticHistory as buildHistory} from "./reflect-history-preview.mjs";
import {buildWeeklyPreview} from "./reflect-weekly-preview.mjs";
const schema=readFileSync(new URL("./reflect-storage-reference.sql",import.meta.url),"utf8");
function makeFixture(){
 const dir=mkdtempSync(join(tmpdir(),"reflect-integrated-")),path=join(dir,"vault.sqlite");
 let db=new DatabaseSync(path);db.exec(schema);
 return {crypto:c,get db(){return db},reopen(){db.close();db=new DatabaseSync(path)},close(){db.close();rmSync(dir,{recursive:true,force:true})}};
}
async function runIntegratedCases({make,makeStore,makeJournal,provision,recover,seal,open,makeFixture,start,transition,buildHistory,buildWeeklyPreview}){
 const assert=x=>{if(!x)throw Error("integration assertion failed")};
 const reject=async f=>{let ok=false;try{await f()}catch{ok=true}assert(ok)};
 let n=0;const test=async f=>{await f();n++};
 const setup=()=>{
  const fixture=makeFixture();
  const auth={authenticated:true,entitled:true,vaultId:"v",sessionId:"s",unlocked:true};
  const session=()=>make({crypto:fixture.crypto,db:fixture.db,readAccount:()=>auth,makeStore,makeJournal,provision,recover,seal,open,journalDependencies:{start,transition,buildHistory,buildWeeklyPreview}});
  let v=session();
  const enroll=async()=>{const {recoveryCode}=await v.prepareEnrollment();await v.confirmEnrollment({recoveryCode,confirmed:true});return recoveryCode};
  const write=async(text="Fictional private reflection",id="a",expectedRecordVersion=0)=>{const d=v.begin({entryId:id,expectedRecordVersion,localDate:"2026-12-10"});const r=d.action({type:"edit",text}).draftRevision;d.action({type:"review",revision:r,method:"read",completed:true});d.action({type:"approve",revision:r,confirmed:true});return d.save(r)};
  const reopen=()=>{v.lock();fixture.reopen();v=session();return v};
  return {auth,enroll,write,reopen,get v(){return v},fixture};
 };
 await test(async()=>{const x=setup();await reject(()=>x.v.begin({entryId:"a",localDate:"2026-12-10"}));await reject(()=>x.v.list());await reject(()=>x.v.read("a"));x.fixture.close()});
 await test(async()=>{const x=setup();const p=await x.v.prepareEnrollment();await reject(()=>x.v.confirmEnrollment({recoveryCode:p.recoveryCode,confirmed:false}));await reject(()=>x.v.confirmEnrollment({recoveryCode:"wrong",confirmed:true}));await reject(()=>x.v.list());await x.v.confirmEnrollment({...p,confirmed:true});assert(x.v.list().items.length===0);x.fixture.close()});
 await test(async()=>{const x=setup();const code=await x.enroll();await x.write("Fictional 🌿");const v=x.reopen();await reject(()=>v.read("a"));await v.unlock({recoveryCode:code});assert((await v.read("a")).text==="Fictional 🌿");x.fixture.close()});
 await test(async()=>{const x=setup();const code=await x.enroll();await x.write();const v=x.reopen();await reject(()=>v.unlock({recoveryCode:"00".repeat(32)}));await reject(()=>v.read("a"));await v.unlock({recoveryCode:code});assert((await v.read("a")).revision===1);x.fixture.close()});
 await test(async()=>{const x=setup();await x.enroll();const d=x.v.begin({entryId:"a",localDate:"2026-12-10"});d.action({type:"edit",text:"unapproved"});await reject(()=>d.save(1));assert(x.v.list().items.length===0);const r=d.action({type:"edit",text:"corrected"}).draftRevision;d.action({type:"review",revision:r,method:"read",completed:true});d.action({type:"approve",revision:r,confirmed:true});await d.save(r);assert((await x.v.read("a")).text==="corrected");x.fixture.close()});
 await test(async()=>{const x=setup();await x.enroll();await x.write();await x.write("new","a",1);await reject(()=>x.write("stale","a",1));assert((await x.v.read("a")).text==="new");x.fixture.close()});
 await test(async()=>{const x=setup();await x.enroll();await x.write();x.auth.entitled=false;assert((await x.v.read("a")).revision===1);await reject(()=>x.write("new","b"));x.v.remove({entryId:"a",expectedRevision:1,confirmed:true});assert(x.v.list().items.length===0);x.fixture.close()});
 await test(async()=>{const x=setup();await x.enroll();const d=x.v.begin({entryId:"a",localDate:"2026-12-10"});d.action({type:"edit",text:"draft"});x.v.lock();await reject(()=>d.action({type:"edit",text:"late"}));await reject(()=>x.v.list());x.fixture.close()});
 await test(async()=>{const x=setup();await x.enroll();await x.write();x.auth.sessionId="other";await reject(()=>x.v.read("a"));x.auth.sessionId="s";await reject(()=>x.v.read("a"));x.fixture.close()});
 await test(async()=>{const x=setup();const code=await x.enroll();await x.write();const v=x.reopen();x.auth.vaultId="other";await reject(()=>v.unlock({recoveryCode:code}));x.fixture.close()});
 await test(async()=>{const x=setup();await x.enroll();await x.write();const v=x.reopen();const p=await v.prepareEnrollment();await reject(()=>v.confirmEnrollment({...p,confirmed:true}));await reject(()=>v.read("a"));x.fixture.close()});
 await test(async()=>{const x=setup();const code=await x.enroll();await x.write();assert(!JSON.stringify(x.v.list()).includes("Fictional private reflection")&&!JSON.stringify(x.v.list()).includes(code));const v=x.reopen();x.auth.entitled=false;await v.unlock({recoveryCode:code});assert((await v.read("a")).revision===1);x.fixture.close()});
 return n;
}
test("12 integrated vault lifecycle cases",async()=>assert.equal(await runIntegratedCases({make,makeStore,makeJournal,provision,recover,seal,open,makeFixture,start,transition,buildHistory,buildWeeklyPreview}),12));
