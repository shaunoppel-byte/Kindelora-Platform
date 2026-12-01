import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeContracts,readContractedMrr} from '../functions/_lib/finance-contracted-mrr.js';
const row=(id,plan,amount)=>({subscription_id:id,plan_id:plan,expected_zar_minor:amount});
test('normalizes annual contracts before rounding total',()=>{const r=summarizeContracts([row('a','monthly',100),row('b','annual',1001),row('c','annual',1001)]);assert.equal(r.annualized_minor,3202);assert.equal(r.mrr_minor,267);assert.equal(r.contracts.length,3);});
test('verified empty result is zero',()=>assert.equal(summarizeContracts([]).mrr_minor,0));
test('invalid or duplicate contracts fail closed',()=>{for(const rows of [[row('a','monthly',0)],[row('a','weekly',1)],[row('a','monthly',1),row('a','annual',2)]])assert.throws(()=>summarizeContracts(rows));});
test('read-only source excludes expired and cancelled contracts',async()=>{const db={prepare(sql){assert.match(sql,/s.status='active'/);assert.match(sql,/s.current_period_end>\?/);return {bind(){return {all:async()=>({success:true,results:[]})}}}}};assert.equal((await readContractedMrr(db,'2026-12-01T00:00:00Z')).mrr_minor,0);});
