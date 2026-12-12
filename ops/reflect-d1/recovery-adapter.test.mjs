import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createRecoveryAdapter} from './recovery-adapter.mjs';
function fixture(t){const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');sql.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));t.after(()=>sql.close());const db={prepare:q=>({bind:(...args)=>({run:async()=>({success:true,meta:{changes:sql.prepare(q).run(...args).changes}}),first:async()=>{const r=sql.prepare(q).get(...args);return r?Object.fromEntries(Object.entries(r).map(([k,v])=>[k,v instanceof Uint8Array?[...v]:v])):null;}})})};return {sql,make:(subject='alice',enabled=true)=>createRecoveryAdapter({db,subject,enabled})};}
const record=(b=2)=>({version:1,epoch:1,iv:Array(12).fill(b),wrapped:Array(48).fill(b)});
test('setup and read actual SQL round trip',async t=>{const {make}=fixture(t),a=make();assert.equal(await a.read(),null);assert.deepEqual(await a.create('vault',record()),{created:true,replayed:false});assert.deepEqual(await a.read(),{vault:'vault',epoch:1,record:record()});});
test('same setup retry reconciles without replacing record',async t=>{const {make,sql}=fixture(t),a=make();await a.create('vault',record());assert.equal((await a.create('vault',record())).replayed,true);assert.equal(sql.prepare('SELECT count(*) n FROM reflect_vault').get().n,1);});
test('different wrapped key or vault denied',async t=>{const {make}=fixture(t),a=make();await a.create('vault',record());await assert.rejects(a.create('vault',record(3)));await assert.rejects(a.create('other',record()));assert.deepEqual((await a.read()).record,record());});
test('owners isolated',async t=>{const {make}=fixture(t),a=make(),b=make('bob');await a.create('vault',record());assert.equal(await b.read(),null);await b.create('vault',record(3));assert.deepEqual((await a.read()).record,record());});
test('malformed records rejected before persistence',async t=>{const {make}=fixture(t),a=make();await assert.rejects(a.create('vault',{...record(),secret:'fiction'}));const r=record();delete r.iv[0];await assert.rejects(a.create('vault',r));await assert.rejects(a.create('vault',{...record(),epoch:2}));assert.equal(await a.read(),null);});
test('disabled and malformed subject denied',t=>{const {make}=fixture(t);assert.throws(()=>make('alice',false));assert.throws(()=>make('../bob'));});
