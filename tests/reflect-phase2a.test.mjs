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
 function wrap(q,args){
  const call=(fn)=>{const s=sql.prepare(q);return /\?\d/.test(q)?s[fn](Object.fromEntries(args.map((v,i)=>['?'+(i+1),v]))):s[fn](...args)};
  return {async first(){return call('get')||null},async run(){const r=call('run');return {success:true,meta:{changes:r.changes}}},async all(){return {success:true,results:call('all')}}};
 }
 async function envFor(memberId='reflect-member'){
  const pepper='fixture-only-reflect-pepper-0123456789';
  sql.prepare('INSERT INTO members(id,email_normalized,email_verified_at,disabled_at) VALUES(?,?,?,NULL)').run(memberId,memberId+'@example.invalid',new Date(Date.now()-1000).toISOString());
  sql.prepare('INSERT INTO plus_customers(id,identity_subject) VALUES(?,?)').run('plus-'+memberId,memberId);
  sql.prepare("INSERT INTO plus_subscriptions(customer_id,brand,status,current_period_end) VALUES(?,'KIN','active',?)").run('plus-'+memberId,new Date(Date.now()+86400000).toISOString());
  const token=memberId==='reflect-member-a'?'a'.repeat(64):memberId==='reflect-member-b'?'b'.repeat(64):'c'.repeat(64);
  sql.prepare('INSERT INTO member_sessions(token_hash,member_id,expires_at) VALUES(?,?,?)').run(await hash(token+pepper),memberId,new Date(Date.now()+86400000).toISOString());
  return {env:{DB:db,MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:pepper,PAYFAST_SANDBOX_DB:{}},cookie:'kindelora_session='+token};
 }
 return {sql,db,envFor};
}

test('vault migration and ciphertext-only API isolate members',async()=>{
 const {sql,envFor}=fixture();
 const a=await envFor('reflect-member-a'),b=await envFor('reflect-member-b');
 const request=(cookie,method='GET',body,extra={})=>new Request(origin+'/api/reflect/vault',{method,headers:{origin,cookie,'content-type':'application/json',...extra},body:body===undefined?undefined:typeof body==='string'?body:JSON.stringify(body)});
 const vault={wrappedKey:'ab'.repeat(36),salt:'cd'.repeat(32),iv:'ef'.repeat(12),kdfIterations:250000};
 let r=await vaultPut({request:request(a.cookie,'PUT',vault),env:a.env});assert.equal(r.status,200);
 r=await vaultGet({request:request(a.cookie),env:a.env});assert.equal(r.status,200);assert.equal((await r.json()).available,true);
 r=await vaultGet({request:request(b.cookie),env:b.env});assert.equal(r.status,200);assert.equal((await r.json()).available,false);
 const entry={entryId:'reflect-'+ '1'.repeat(32),revision:1,iv:'01'.repeat(12),ciphertext:'02'.repeat(34)};
 r=await entriesPost({request:new Request(origin+'/api/reflect/entries',{method:'POST',headers:{origin,cookie:a.cookie,'content-type':'application/json'},body:JSON.stringify(entry)}),env:a.env});assert.equal(r.status,200);
 r=await entriesGet({request:new Request(origin+'/api/reflect/entries',{headers:{origin,cookie:b.cookie}}),env:b.env});assert.equal((await r.json()).entries.length,0);
 r=await entriesGet({request:new Request(origin+'/api/reflect/entries',{headers:{origin,cookie:a.cookie}}),env:a.env});assert.equal((await r.json()).entries.length,1);
 r=await entriesPost({request:new Request(origin+'/api/reflect/entries',{method:'POST',headers:{origin,cookie:a.cookie,'content-type':'application/json'},body:JSON.stringify(entry)}),env:a.env});assert.equal(r.status,409);
 r=await entriesDelete({request:new Request(origin+'/api/reflect/entries',{method:'DELETE',headers:{origin,cookie:a.cookie,'content-type':'application/json'},body:JSON.stringify({entryId:entry.entryId})}),env:a.env});assert.equal(r.status,200);
 r=await vaultDelete({request:request(a.cookie,'DELETE'),env:a.env});assert.equal(r.status,200);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_vaults').get().n,0);
 assert.equal(sql.prepare('SELECT COUNT(*) n FROM reflect_entries').get().n,0);
});

test('REFLECT API rejects invalid origin, unauthenticated access and plaintext-bearing entries',async()=>{
 const {envFor}=fixture();const {env,cookie}=await envFor();
 let r=await entriesGet({request:new Request(origin+'/api/reflect/entries',{headers:{origin:'https://example.invalid',cookie}}),env});assert.equal(r.status,403);
 r=await entriesGet({request:new Request(origin+'/api/reflect/entries',{headers:{origin}}),env});assert.equal(r.status,401);
 r=await entriesPost({request:new Request(origin+'/api/reflect/entries',{method:'POST',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({entryId:'reflect-'+'1'.repeat(32),revision:1,iv:'01'.repeat(12),ciphertext:'02'.repeat(34),title:'plain text'})}),env});assert.equal(r.status,400);
});
