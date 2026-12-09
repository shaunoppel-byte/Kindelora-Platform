import test from 'node:test';
import assert from 'node:assert/strict';
import {countFirstCustomerCandidates} from '../functions/_lib/first-customer-evidence.mjs';
const date='2026-12-09T10:00:00.000Z';
const db=(result)=>({prepare(sql){assert.match(sql,/COUNT\(DISTINCT m.id\)/);assert.match(sql,/payfast_itn_and_server_validation/);assert.match(sql,/o.amount_minor>0/);assert.match(sql,/m.id<>\?/);assert.match(sql,/trial-qa-/);return {bind(owner,asOf){assert.equal(owner,'owner');assert.equal(asOf,date);return {all:async()=>result};}}}});
test('zero and positive verified candidate counts are distinct from unavailable',async()=>{for(const count of [0,1,7])assert.equal(await countFirstCustomerCandidates(db({success:true,results:[{count}]}),'owner',date),count);for(const result of [{success:false},{success:true,results:[]},{success:true,results:[{count:-1}]}])await assert.rejects(()=>countFirstCustomerCandidates(db(result),'owner',date));});
