import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeTrials} from '../functions/_lib/finance-trial-cohort.mjs';
const DAY=86400000,now=Date.parse('2026-12-30T10:00:00Z');
const started=(ref,plan='monthly',ago=20,paid=false,extra={})=>{
 const start=now-ago*DAY,amount=plan==='annual'?899900:89900;
 return {reference:ref,plan,accepted_ms:start,amount_minor:amount,bill_ms:start+7*DAY,status:ago<7?'trialing':'expired',start_ms:start,end_ms:start+7*DAY,cancel_ms:null,first_paid_ms:paid?start+7*DAY:null,first_paid_minor:paid?amount:null,verified:paid?1:null,...extra};
};
test('active trial never dilutes mature conversion rate; verified payments only',()=>{
 const d=summarizeTrials([started('a','monthly',20,true),started('b'),started('c','monthly',2)],now);
 assert.equal(d.total.started,3);assert.equal(d.total.matured,2);assert.equal(d.total.converted,1);
 assert.equal(d.total.conversion_percent,50);assert.equal(d.total.active,1);
 assert.equal(d.total.projected_active_conversions,.5);assert.equal(d.total.projected_active_gross_minor,44950);
});
test('unstarted opt-in is counted but not a verified trial',()=>{
 const r=started('a','monthly',1,false,{start_ms:null,end_ms:null,status:'reserved'});
 const d=summarizeTrials([r],now);assert.equal(d.total.opted_in,1);assert.equal(d.total.pending_setup,1);assert.equal(d.total.started,0);assert.equal(d.total.conversion_percent,null);assert.equal(d.total.projected_active_conversions,null);
});
test('no fabricated rate for empty source or plan without mature history',()=>{
 const d=summarizeTrials([started('a','monthly',20,true),started('b','annual',1)],now);
 assert.equal(d.plans.annual.conversion_percent,null);assert.equal(d.total.projected_active_gross_minor,null);assert.equal(summarizeTrials([],now).total.conversion_percent,null);
});
test('annual forecast uses full annual quote and distinct plan rates',()=>{
 const d=summarizeTrials([started('a','annual',20,true),started('b','annual',1),started('c','monthly',20),started('d','monthly',1)],now);
 assert.equal(d.total.projected_active_conversions,1);assert.equal(d.total.projected_active_gross_minor,899900);
});
test('cancelled trials stay in mature denominator, not forecast pipeline',()=>{
 const r=started('a','monthly',20,false,{status:'cancelled',cancel_ms:now-19*DAY});
 const d=summarizeTrials([r],now);assert.equal(d.total.matured,1);assert.equal(d.total.cancelled,1);assert.equal(d.total.conversion_percent,0);assert.equal(d.total.active,0);
});
test('late conversions separately counted but outside defined observation window',()=>{
 const r=started('a','monthly',20,true,{first_paid_ms:now-DAY});
 const d=summarizeTrials([r],now);assert.equal(d.total.converted,1);assert.equal(d.total.conversion_percent,0);
});
test('invalid receipt, early receipt, duplicate and amount mismatch fail closed',()=>{
 const a=started('a','monthly',20,true);
 for(const rows of [[a,a],[{...a,verified:0}],[{...a,first_paid_minor:0}],[{...a,first_paid_ms:a.bill_ms-1}]])assert.throws(()=>summarizeTrials(rows,now));
});
