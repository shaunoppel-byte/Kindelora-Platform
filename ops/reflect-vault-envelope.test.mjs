import test from "node:test";
import assert from "node:assert/strict";
import {webcrypto as crypto} from "node:crypto";
import {makeSyntheticKey,seal,open} from "./reflect-vault-envelope.mjs";
import {createSyntheticVaultSession} from "./reflect-vault-session.mjs";
const scope={vaultId:"synthetic-vault",entryId:"synthetic-entry",revision:1,keyVersion:1};
const message="Synthetic reflection — 🌿";
const fixture=async()=>{const key=await makeSyntheticKey(crypto);return {key,envelope:await seal(crypto,key,scope,message)}};
test("round trip preserves exact text",async()=>{const {key,envelope}=await fixture();assert.equal(await open(crypto,key,scope,envelope),message);assert.ok(!JSON.stringify(envelope).includes(message));assert.equal(key.extractable,false)});
test("BOM and Unicode round trip",async()=>{const key=await makeSyntheticKey(crypto);const s="\ufeff🌿";assert.equal(await open(crypto,key,scope,await seal(crypto,key,scope,s)),s)});
test("fresh encryptions have distinct IV and ciphertext",async()=>{const {key,envelope}=await fixture();const e=await seal(crypto,key,scope,message);assert.notEqual(e.iv,envelope.iv);assert.notEqual(e.ciphertext,envelope.ciphertext)});
test("wrong key denied",async()=>{const {envelope}=await fixture();await assert.rejects(open(crypto,await makeSyntheticKey(crypto),scope,envelope))});
for(const [field,value] of Object.entries({vaultId:"other-vault",entryId:"other-entry",revision:2,keyVersion:2})){
 test("scope mismatch "+field,async()=>{const {key,envelope}=await fixture();await assert.rejects(open(crypto,key,{...scope,[field]:value},envelope));await assert.rejects(open(crypto,key,{...scope,[field]:value},{...envelope,[field]:value}))});
}
test("ciphertext and IV tampering denied",async()=>{const {key,envelope}=await fixture();for(const field of ["iv","ciphertext"]){const v=envelope[field];await assert.rejects(open(crypto,key,scope,{...envelope,[field]:(v[0]==="0"?"1":"0")+v.slice(1)}))}});
test("malformed envelope denied",async()=>{const {key,envelope}=await fixture();for(const e of [{...envelope,version:2},{...envelope,algorithm:"none"},{...envelope,iv:"ff"},{...envelope,ciphertext:"00"},{...envelope,text:message}])await assert.rejects(open(crypto,key,scope,e))});
test("invalid draft and lossy encoding denied",async()=>{const key=await makeSyntheticKey(crypto);for(const t of ["","  ","x".repeat(20001),"\ud800"])await assert.rejects(seal(crypto,key,scope,t))});
test("exportable key rejected",async()=>{const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},true,["encrypt","decrypt"]);await assert.rejects(seal(crypto,key,scope,message))});
const session=async()=>{const key=await makeSyntheticKey(crypto);const s=createSyntheticVaultSession({crypto,key,...scope});s.act({type:"edit",text:message});return {s,key}};
const approve=s=>{s.act({type:"review",revision:1,method:"read",completed:true});s.act({type:"approve",revision:1,confirmed:true})};
test("approved journal encrypts and cannot save twice",async()=>{const {s,key}=await session();approve(s);const envelope=await s.save(1);assert.equal(await open(crypto,key,scope,envelope),message);await assert.rejects(s.save(1))});
test("unapproved and stale revisions cannot encrypt",async()=>{const {s}=await session();await assert.rejects(s.save(1));approve(s);s.act({type:"edit",text:"Changed"});await assert.rejects(s.save(1));await assert.rejects(s.save(2))});
test("lock rejects subsequent actions and save",async()=>{const {s}=await session();approve(s);s.lock();await assert.rejects(s.save(1));assert.throws(()=>s.act({type:"edit",text:"new"}))});
test("lock during encryption denies handoff",async()=>{const {s}=await session();approve(s);const p=s.save(1);s.lock();await assert.rejects(p)});
test("parallel save denied",async()=>{const {s}=await session();approve(s);const first=s.save(1);await assert.rejects(s.save(1));assert.equal((await first).revision,1)});
