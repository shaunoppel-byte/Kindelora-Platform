import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {webcrypto as crypto} from "node:crypto";
import {createIntegratedVault} from "./reflect-integrated-vault.mjs";
import {createDurableVaultStore} from "./reflect-durable-vault-store.mjs";
import {createSyntheticJournalClient} from "./reflect-journal-client.mjs";
import {provisionRecovery,recoverVaultKey} from "./reflect-key-recovery.mjs";
import {seal,open} from "./reflect-vault-envelope.mjs";
import {start,transition} from "./reflect-review-prototype.mjs";
import {buildSyntheticHistory} from "./reflect-history-preview.mjs";
import {buildWeeklyPreview} from "./reflect-weekly-preview.mjs";
const schema=readFileSync(new URL("./reflect-storage-reference.sql",import.meta.url),"utf8");
function fixture(t,provision=provisionRecovery){
 const db=new DatabaseSync(":memory:");db.exec(schema);t.after(()=>db.close());
 const auth={authenticated:true,entitled:true,vaultId:"fictional-vault",sessionId:"fictional-session"};
 const make=()=>createIntegratedVault({crypto,db,readAccount:()=>auth,makeStore:createDurableVaultStore,makeJournal:createSyntheticJournalClient,provision,recover:recoverVaultKey,seal,open,journalDependencies:{start,transition,buildHistory:buildSyntheticHistory,buildWeeklyPreview}});
 const count=()=>db.prepare("SELECT count(*) AS n FROM reflect_recovery_records").get().n;
 const enroll=async v=>{const p=await v.prepareEnrollment();await v.confirmEnrollment({...p,confirmed:true});return p.recoveryCode};
 const write=async(v,id,text)=>{const d=v.begin({entryId:id,localDate:"2026-12-10"});const r=d.action({type:"edit",text}).draftRevision;d.action({type:"review",revision:r,method:"read",completed:true});d.action({type:"approve",revision:r,confirmed:true});return d.save(r)};
 return {db,auth,make,count,enroll,write};
}
test("cancelled enrollment never stores a wrapped key and cannot be confirmed",async t=>{const x=fixture(t),v=x.make(),p=await v.prepareEnrollment();assert.equal(v.status().enrollmentPending,true);v.cancelEnrollment();assert.equal(x.count(),0);await assert.rejects(v.confirmEnrollment({...p,confirmed:true}));const code=await x.enroll(v);assert.notEqual(code,p.recoveryCode);assert.equal(x.count(),1)});
test("entitlement loss during real key generation rejects enrollment",async t=>{let release;const gate=new Promise(r=>release=r);const x=fixture(t,async(c,s)=>{const p=await provisionRecovery(c,s);await gate;return p}),v=x.make();const p=v.prepareEnrollment();x.auth.entitled=false;release();await assert.rejects(p);assert.equal(v.status().enrollmentPending,false);assert.equal(x.count(),0)});
test("observed entitlement loss invalidates a prepared real recovery code",async t=>{const x=fixture(t),v=x.make(),p=await v.prepareEnrollment();x.auth.entitled=false;assert.equal(v.status().enrollmentPending,false);x.auth.entitled=true;await assert.rejects(v.confirmEnrollment({...p,confirmed:true}));assert.equal(x.count(),0)});
test("report source projects approved metadata but excludes private words",async t=>{const x=fixture(t),v=x.make();await x.enroll(v);await x.write(v,"a","Fictional words not for report source");const s=await v.reportSource({weekStart:"2026-12-07",selectedIds:["a"]});assert.equal(s.entries.length,1);assert.equal(s.entries[0].phase,"approved");assert.equal(s.entries[0].localDate,"2026-12-10");assert.equal(Object.hasOwn(s.entries[0],"text"),false);assert.equal(JSON.stringify(s).includes("Fictional words"),false);assert.equal((await v.weekly({weekStart:"2026-12-07",selectedIds:["a"]})).entryCount,1)});
test("recovery after cancellation preserves existing report access but denies new writes",async t=>{const x=fixture(t),v=x.make(),code=await x.enroll(v);await x.write(v,"a","Fictional journal");v.lock();x.auth.entitled=false;const recovered=x.make();await recovered.unlock({recoveryCode:code});assert.equal((await recovered.reportSource({weekStart:"2026-12-07",selectedIds:["a"]})).entries.length,1);await assert.rejects(x.write(recovered,"b","Not permitted"));assert.equal(recovered.list().items.length,1)});
test("lock during real key generation does not persist enrollment",async t=>{let release;const gate=new Promise(r=>release=r);const x=fixture(t,async(c,s)=>{const p=await provisionRecovery(c,s);await gate;return p}),v=x.make();const p=v.prepareEnrollment();v.lock();release();await assert.rejects(p);assert.equal(x.count(),0);assert.throws(()=>v.status())});
