import test from "node:test";
import assert from "node:assert/strict";
import {createD1CiphertextStore} from "./reflect-d1-ciphertext-store.mjs";
async function runCases(make){
 const assert=x=>{if(!x)throw Error("D1 contract assertion")};const rejects=async f=>{let ok=false;try{await f()}catch{ok=true}assert(ok)};let n=0;const test=async f=>{await f();n++};
 function fixture(){
  const auth={authenticated:true,subject:"subject-a",vaultId:"vault-a",sessionId:"session-a",entitled:true};
  const calls=[];let changes=1,success=true,rows=[],row=null,delay=null;
  const db={prepare:sql=>({bind:(...args)=>{calls.push({sql,args});const wait=async v=>{if(delay)await delay;return v};return {run:()=>wait({success,meta:{changes}}),first:()=>wait(row),all:()=>wait({success,results:rows})}}})};
  const s=make({db,readAuthority:async()=>auth});
  const e=(entryId="a",revision=1)=>({version:1,algorithm:"AES-256-GCM",vaultId:auth.vaultId,entryId,revision,keyVersion:1,iv:"01".repeat(12),ciphertext:"ab".repeat(20)});
  const rec=()=>({version:1,vaultId:auth.vaultId,keyVersion:1,iv:"01".repeat(12),wrapped:"ab".repeat(48)});
  const put=(o={})=>s.put({entryId:"a",expectedRevision:0,envelope:e(),...o});
  return {s,auth,calls,e,rec,put,setChanges:v=>changes=v,setSuccess:v=>success=v,setRows:v=>rows=v,setRow:v=>row=v,hold(){let release;delay=new Promise(r=>release=r);return release}};
 }
 await test(async()=>{const x=fixture();x.auth.authenticated=false;await rejects(()=>x.put());assert(x.calls.length===0)});
 await test(async()=>{const x=fixture();x.auth.entitled=false;await rejects(()=>x.put());await rejects(()=>x.s.saveRecovery(x.rec()));assert(x.calls.length===0)});
 await test(async()=>{const x=fixture();await x.put();assert(x.calls[0].args[0]==="vault-a"&&x.calls[0].sql.includes("EXISTS")&&x.calls[0].sql.includes("count(*)")&&x.calls[0].sql.includes("ON CONFLICT"))});
 await test(async()=>{const x=fixture();await x.put({expectedRevision:1,envelope:x.e("a",2)});assert(x.calls[0].sql.includes("revision=? AND deleted=0")&&x.calls[0].args.includes(1))});
 await test(async()=>{const x=fixture();x.setChanges(0);await rejects(()=>x.put());x.setChanges(2);await rejects(()=>x.put());x.setSuccess(false);x.setChanges(1);await rejects(()=>x.put())});
 await test(async()=>{const x=fixture();await rejects(()=>x.put({vaultId:"other"}));await rejects(()=>x.put({envelope:{...x.e(),vaultId:"other"}}));await rejects(()=>x.put({envelope:{...x.e(),keyVersion:2}}));await rejects(()=>x.put({envelope:{...x.e(),plaintext:"secret"}}));assert(x.calls.length===0)});
 await test(async()=>{const x=fixture();await rejects(()=>x.put({entryId:"a' OR 1=1"}));await rejects(()=>x.put({expectedRevision:1}));await rejects(()=>x.put({envelope:{...x.e(),ciphertext:"plaintext"}}));assert(x.calls.length===0)});
 await test(async()=>{const x=fixture();x.auth.entitled=false;x.setRow({vault_id:"vault-a",entry_id:"a",revision:1,key_version:1,iv:"01".repeat(12),ciphertext:"ab".repeat(20)});assert((await x.s.get("a")).vaultId==="vault-a"&&x.calls[0].args[0]==="vault-a")});
 await test(async()=>{const x=fixture();x.setRow({vault_id:"other",entry_id:"a",revision:1,key_version:1,iv:"01".repeat(12),ciphertext:"ab".repeat(20)});await rejects(()=>x.s.get("a"))});
 await test(async()=>{const x=fixture();x.setRows([{entry_id:"a",revision:1},{entry_id:"b",revision:2}]);const r=await x.s.list({limit:1});assert(r.items.length===1&&r.nextAfterId==="a"&&!JSON.stringify(r).includes("ciphertext")&&x.calls[0].sql.startsWith("SELECT entry_id,revision"))});
 await test(async()=>{const x=fixture();await rejects(()=>x.s.list({limit:26}));await rejects(()=>x.s.list({vaultId:"other"}));assert(x.calls.length===0);x.setRows([{entry_id:"b",revision:1},{entry_id:"a",revision:1}]);await rejects(()=>x.s.list())});
 await test(async()=>{const x=fixture();x.auth.entitled=false;await rejects(()=>x.s.remove({entryId:"a",expectedRevision:1,confirmed:false}));assert((await x.s.remove({entryId:"a",expectedRevision:1,confirmed:true})).deleted&&x.calls[0].sql.includes("ciphertext=NULL")&&x.calls[0].args[0]==="vault-a")});
 await test(async()=>{const x=fixture();await x.s.saveRecovery(x.rec());assert(x.calls[0].sql.includes("ON CONFLICT"));await rejects(()=>x.s.saveRecovery({...x.rec(),recoveryCode:"secret"}));assert(x.calls.length===1)});
 await test(async()=>{const x=fixture();x.auth.entitled=false;x.setRow({vault_id:"vault-a",key_version:1,iv:"01".repeat(12),wrapped:"ab".repeat(48)});assert((await x.s.getRecovery()).keyVersion===1);x.setRow({vault_id:"other",key_version:1,iv:"01".repeat(12),wrapped:"ab".repeat(48)});await rejects(()=>x.s.getRecovery())});
 await test(async()=>{const x=fixture();await x.s.list();x.auth.sessionId="other";await rejects(()=>x.s.list());x.auth.sessionId="session-a";await rejects(()=>x.s.list());assert(x.calls.length===1)});
 await test(async()=>{const x=fixture(),release=x.hold(),p=x.s.list();for(let i=0;i<8;i++)await Promise.resolve();assert(x.calls.length===1);x.auth.subject="other";release();await rejects(()=>p);await rejects(()=>x.s.list())});
 await test(async()=>{const x=fixture(),release=x.hold(),p=x.put();for(let i=0;i<8;i++)await Promise.resolve();assert(x.calls.length===1);x.s.lock();release();await rejects(()=>p);await rejects(()=>x.put())});
 await test(async()=>{const x=fixture(),release=x.hold(),p=x.s.list();await rejects(()=>x.s.list());release();await p;assert(x.calls.length===1)});
 return n;
}
test("18 async ciphertext storage contract cases",async()=>assert.equal(await runCases(createD1CiphertextStore),18));
