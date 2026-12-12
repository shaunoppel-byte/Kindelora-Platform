import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {queries as q} from './queries.mjs';
const schema=readFileSync(new URL('./schema.sql',import.meta.url),'utf8');
const iv=Buffer.alloc(12,1), cipher=Buffer.alloc(17,2), wrap=Buffer.alloc(48,3);
function fixture(t){const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');db.exec(schema);t.after(()=>db.close());const run=(name,...args)=>db.prepare(q[name]).run(...args).changes;const get=(name,...args)=>db.prepare(q[name]).get(...args);run('setup','alice','vault-a',iv,wrap);return {db,run,get};}
test('setup cannot replace existing wrapped key',t=>{const {run,db}=fixture(t);assert.equal(run('setup','alice','other',iv,wrap),0);assert.equal(db.prepare('SELECT vault FROM reflect_vault').get().vault,'vault-a');});
test('create only at expected revision zero',t=>{const {run}=fixture(t);assert.equal(run('create','alice','entry',1,iv,cipher,1),0);assert.equal(run('create','alice','entry',1,iv,cipher,0),1);assert.equal(run('create','alice','entry',2,iv,cipher,0),0);});
test('foreign key rejects entry without vault',t=>{const {run}=fixture(t);assert.throws(()=>run('create','bob','entry',1,iv,cipher,0));});
test('owner scope read and update',t=>{const {run,get}=fixture(t);run('create','alice','entry',1,iv,cipher,0);assert.equal(get('read','bob','entry'),undefined);assert.equal(run('update',2,iv,cipher,'bob','entry',1,2),0);assert.equal(get('read','alice','entry').revision,1);});
test('compare-and-set rejects stale and nonadvancing revision',t=>{const {run,get}=fixture(t);run('create','alice','entry',1,iv,cipher,0);assert.equal(run('update',2,iv,cipher,'alice','entry',1,2),1);assert.equal(run('update',3,iv,cipher,'alice','entry',1,3),0);assert.equal(run('update',2,iv,cipher,'alice','entry',2,2),0);assert.equal(get('read','alice','entry').revision,2);});
test('deletion removes payload and forbids resurrection',t=>{const {run,get,db}=fixture(t);run('create','alice','entry',1,iv,cipher,0);assert.equal(run('remove','bob','entry',1),0);assert.equal(run('remove','alice','entry',2),0);assert.equal(run('remove','alice','entry',1),1);assert.equal(get('read','alice','entry'),undefined);assert.equal(run('create','alice','entry',2,iv,cipher,0),0);assert.equal(run('update',2,iv,cipher,'alice','entry',1,2),0);assert.equal(db.prepare('SELECT ciphertext FROM reflect_entry').get().ciphertext,null);});
test('schema rejects invalid payload shape',t=>{const {run}=fixture(t);for(const [v,c] of [[iv,'plaintext'],[Buffer.alloc(11),cipher],[iv,Buffer.alloc(16)]])assert.throws(()=>run('create','alice','entry',1,v,c,0));});
test('export pagination scoped to owner and excludes deleted',t=>{const {run,db}=fixture(t);run('setup','bob','vault-b',iv,wrap);for(const id of ['a','b','c'])run('create','alice',id,1,iv,cipher,0);run('create','bob','d',1,iv,cipher,0);run('remove','alice','b',1);const page=cursor=>db.prepare(q.export).all('alice',cursor,1).map(x=>x.entry);assert.deepEqual(page(''),['a']);assert.deepEqual(page('a'),['c']);assert.deepEqual(page('c'),[]);});
