import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createPrivateSession} from './reflect-private-session.mjs';
import {createVaultKey} from './reflect-vault-envelope.mjs';
import {openSyntheticStore} from './reflect-vault-store.mjs';
async function fixture(t){const dir=mkdtempSync(join(tmpdir(),'reflect-integrated-'));let principal={authenticated:true,accountId:'alice',canWrite:true};const resolve=s=>s==='a'?principal:s==='b'?{authenticated:true,accountId:'bob',canWrite:true}:null;const db=openSyntheticStore(join(dir,'vault.db'),resolve);t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});const key=await createVaultKey();const make=(store=db,session='a')=>createPrivateSession({store,resolvePrincipal:resolve,session});const vault=make();vault.unlock(key);return {db,key,make,vault,change:p=>{principal=p;}};}
function approve(v,text='Synthetic private reflection 🌿'){v.begin('entry');const d=v.edit(text);v.review(d.revision);v.approve(d.revision,true);}
test('approved text encrypts, persists, decrypts exactly',async t=>{const {vault:v,db}=await fixture(t);approve(v);await v.save();assert.equal((await v.read('entry')).text,'Synthetic private reflection 🌿');assert.equal(v.view(),null);assert.ok(!JSON.stringify(db.exportEncrypted('a')).includes('Synthetic private reflection'));});
test('draft cannot save before review and explicit approval',async t=>{const {vault:v,db}=await fixture(t);v.begin('entry');v.edit('synthetic');await assert.rejects(v.save());assert.deepEqual(db.exportEncrypted('a'),[]);});
test('edit invalidates previous approval',async t=>{const {vault:v}=await fixture(t);approve(v);v.edit('changed');await assert.rejects(v.save());});
test('stale review and explicit confirmation rejected',async t=>{const {vault:v}=await fixture(t);v.begin('entry');v.edit('one');v.edit('two');assert.throws(()=>v.review(1));v.review(2);assert.throws(()=>v.approve(2,false));});
test('lock clears draft and prevents access',async t=>{const {vault:v,key}=await fixture(t);approve(v);v.lock();assert.throws(()=>v.view());await assert.rejects(v.save());v.unlock(key);assert.equal(v.view(),null);});
test('lock during encryption prevents persistence',async t=>{const {vault:v,db}=await fixture(t);approve(v);const p=v.save();v.lock();await assert.rejects(p);assert.deepEqual(db.exportEncrypted('a'),[]);});
test('identity change while encrypting prevents persistence',async t=>{const {vault:v,db,change}=await fixture(t);approve(v);const p=v.save();change({authenticated:true,accountId:'bob',canWrite:true});await assert.rejects(p);assert.deepEqual(db.exportEncrypted('a'),[]);});
test('discard prevents save',async t=>{const {vault:v}=await fixture(t);approve(v);v.discard();await assert.rejects(v.save());});
test('acknowledgement loss retries same ciphertext exactly once',async t=>{const {db,key,make}=await fixture(t);let first=true;const v=make({...db,save(...args){const result=db.save(...args);if(first){first=false;throw Error('synthetic acknowledgement lost');}return result;}});v.unlock(key);approve(v);await assert.rejects(v.save());assert.equal(v.view(),null);assert.throws(()=>v.begin('another'));const prior=db.read('a','entry');assert.equal((await v.save()).replayed,true);assert.deepEqual(db.read('a','entry'),prior);assert.equal(db.exportEncrypted('a').length,1);});
test('parallel save rejected',async t=>{const {vault:v,db}=await fixture(t);approve(v);const p=v.save();await assert.rejects(v.save());await p;assert.equal(db.exportEncrypted('a').length,1);});
test('wrong account cannot read even with same key',async t=>{const {vault:v,key,make}=await fixture(t);approve(v);await v.save();const other=make(undefined,'b');other.unlock(key);assert.equal(await other.read('entry'),null);});
test('wrong key cannot decrypt stored content',async t=>{const {vault:v,make}=await fixture(t);approve(v);await v.save();const other=make();other.unlock(await createVaultKey());await assert.rejects(other.read('entry'));});
test('lock during decrypt prevents plaintext delivery',async t=>{const {vault:v}=await fixture(t);approve(v);await v.save();const p=v.read('entry');v.lock();await assert.rejects(p);});
test('cancelled member retains retrieval export delete but not new writes',async t=>{const {vault:v,change}=await fixture(t);approve(v);await v.save();change({authenticated:true,accountId:'alice',canWrite:false});assert.equal((await v.read('entry')).revision,1);assert.equal(v.exportEncrypted().length,1);assert.throws(()=>v.begin('another'));v.remove('entry',1);assert.equal(await v.read('entry'),null);});
test('stored entry not overwritten by new draft',async t=>{const {vault:v}=await fixture(t);approve(v);await v.save();assert.throws(()=>v.begin('entry'));});
