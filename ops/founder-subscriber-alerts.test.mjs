import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectFounderAlerts,normalizeFounderAlert,formatFounderAlert,sourceQueries} from '../functions/_lib/founder-subscriber-alerts.mjs';
const DAY=86400000,t=Date.parse('2026-12-10T03:00:00.000Z');
const ctx={sinceMs:t-60000,untilMs:t+60000,ownerMemberId:'founder_123456',excludedMemberIds:['internal_123456']};
const paid={source_id:'kin_direct_123',member_id:'member_123456',plan:'monthly',amount_minor:16000,occurred_at:new Date(t).toISOString(),membership_status:'active'};
const trial={source_id:'kin_live_trial_123',member_id:'member_123456',plan:'annual',amount_minor:160000,trial_status:'trialing',trial_start_ms:t,trial_end_ms:t+7*DAY,next_charge_ms:t+8*DAY};
test('verified paid alert uses gross amount and SAST without member or order ID',()=>{
 const e=normalizeFounderAlert(paid,'initial',ctx),m=formatFounderAlert(e);
 assert.equal(e.type,'paid');assert.equal(e.eventKey,'paid:kin_direct_123');
 assert.match(m.text,/ZAR 160\.00/);assert.match(m.text,/05:00 SAST/);assert.doesNotMatch(m.text,/member_123456|kin_direct_123/);
});
test('trial alert is not represented as received revenue',()=>{
 const e=normalizeFounderAlert(trial,'trial',ctx),m=formatFounderAlert(e);
 assert.equal(e.type,'trial');assert.match(m.text,/Potential recurring payment: ZAR 1600\.00/);assert.match(m.text,/No paid revenue/);
});
test('trial conversion has distinct stable paid key',()=>{
 const e=normalizeFounderAlert({...paid,source_id:trial.source_id},'conversion',ctx);
 assert.notEqual(e.eventKey,normalizeFounderAlert(trial,'trial',ctx).eventKey);assert.match(formatFounderAlert(e).text,/converted/);
});
test('excludes founder, explicit internal IDs and test accounts',()=>{
 for(const member_id of [ctx.ownerMemberId,'internal_123456','trial-qa-123456','wellbeing-prod-qa-123456','sandbox-123456','test-123456'])assert.equal(normalizeFounderAlert({...paid,member_id},'initial',ctx),null);
});
test('rejects unpaid, out-of-window, malformed or wrong origin evidence',()=>{
 for(const patch of [{amount_minor:0},{membership_status:'pending'},{occurred_at:new Date(t-120000).toISOString()},{plan:'free'},{source_id:trial.source_id}])assert.throws(()=>normalizeFounderAlert({...paid,...patch},'initial',ctx));
});
test('rejects reservations and invalid trial schedule',()=>{
 for(const patch of [{trial_status:'reserved'},{trial_end_ms:t+DAY},{next_charge_ms:t+DAY}])assert.throws(()=>normalizeFounderAlert({...trial,...patch},'trial',ctx));
});
test('later cancellation is reported without pretending current status active',()=>{
 const e=normalizeFounderAlert({...trial,trial_status:'cancelled'},'trial',ctx);
 assert.match(formatFounderAlert(e).text,/Current recorded status: cancelled/);
});
test('source unavailable remains distinct from empty verified source',async()=>{
 const db={prepare(sql){return {bind(){return {async all(){if(sql===sourceQueries.conversion)throw Error('missing schema');return {success:true,results:sql===sourceQueries.initial?[paid]:[]}}}}}}};
 const x=await collectFounderAlerts(db,ctx);
 assert.equal(x.complete,false);assert.equal(x.sources.find(s=>s.source==='conversion').available,false);assert.equal(x.sources.find(s=>s.source==='trial').available,true);assert.equal(x.sources.find(s=>s.source==='initial').events.length,1);
});
test('duplicate source rows fail closed',async()=>{
 const db={prepare(sql){return {bind(){return {async all(){return {success:true,results:sql===sourceQueries.initial?[paid,paid]:[]}}}}}}};
 const x=await collectFounderAlerts(db,ctx);assert.equal(x.sources.find(s=>s.source==='initial').available,false);
});
test('invalid owner configuration fails before any source query',async()=>{
 let called=false;await assert.rejects(collectFounderAlerts({prepare(){called=true}},{...ctx,ownerMemberId:''}));assert.equal(called,false);
});
