import test from 'node:test';
import assert from 'node:assert/strict';
import {TRIAL_MS,TERMS_VERSION,subscriptionChoices,subscriptionOffer,trialSchedule,consentMatches,trialPayFastFields,subscriptionAccess} from './group-subscription-trial.mjs';
const now=Date.parse('2026-12-06T10:00:00Z');
const end=now+TRIAL_MS;
const base={amountMinor:15999,currency:'ZAR',quoteRef:'quote-1',memberRef:'member-1',nowMs:now,trialReleaseReady:true};
const offer=(plan='monthly',mode='trial')=>subscriptionOffer({...base,plan,mode});
const schedule=o=>trialSchedule({offer:o,trialStartMs:now,providerBillingDate:'2026-12-13',providerEarliestChargeMs:end,noticeDeliveredMs:now});
const consent=(o,s)=>({...o,...s,explicit:true,acceptedAtMs:now});
const gates={releaseReady:true,providerScheduleVerified:true,reservationVerified:true,noticeDeliveryVerified:true};
test('immediate and trial options; trial disabled by default',()=>{
 assert.deepEqual(subscriptionChoices().map(x=>x.available),[true,false]);
 assert.throws(()=>subscriptionOffer({...base,plan:'monthly',mode:'trial',trialReleaseReady:false}),/trial_not_released/);
 for(const p of ['monthly','annual'])assert.equal(offer(p,'immediate').initialMinor,15999);
});
test('both trials charge zero now and exact recurring amount after seven days',()=>{
 for(const p of ['monthly','annual']){
  const o=offer(p),s=schedule(o);
  assert.equal(s.trialEndsAtMs-now,TRIAL_MS);
  assert.deepEqual(trialPayFastFields({offer:o,schedule:s,consent:consent(o,s),...gates}),{amount:'0.00',subscription_type:'1',billing_date:'2026-12-13',recurring_amount:'159.99',frequency:p==='monthly'?'3':'6',cycles:'0'});
 }
});
test('annual quote amount never replaced with monthly amount',()=>{
 const o=subscriptionOffer({...base,plan:'annual',mode:'trial',amountMinor:159999});
 const s=schedule(o);
 assert.equal(trialPayFastFields({offer:o,schedule:s,consent:consent(o,s),...gates}).recurring_amount,'1599.99');
});
test('reject premature charge and late notice',()=>{
 const o=offer(),s=schedule(o);
 assert.throws(()=>trialSchedule({offer:o,...s,providerEarliestChargeMs:end-1}),/premature/);
 assert.throws(()=>trialSchedule({offer:o,...s,noticeDeliveredMs:now+1}),/invalid_trial_timing/);
 assert.throws(()=>trialSchedule({offer:o,...s,providerBillingDate:'2026-12-12'}),/billing_date/);
});
test('requires explicit quote-bound consent, plan, identity and amount',()=>{
 const o=offer(),s=schedule(o),c=consent(o,s);
 assert.equal(consentMatches({offer:o,schedule:s,consent:c}),true);
 for(const change of [{explicit:false},{recurringMinor:1},{plan:'annual'},{memberRef:'other'},{termsVersion:'old'},{providerBillingDate:'2026-12-12'},{trialEndsAtMs:end+1}]){
  assert.throws(()=>trialPayFastFields({offer:o,schedule:s,consent:{...c,...change},...gates}),/consent_mismatch/);
 }
});
test('missing release, provider, reservation or reminder evidence blocks form',()=>{
 const o=offer(),s=schedule(o);
 for(const gate of Object.keys(gates))assert.throws(()=>trialPayFastFields({offer:o,schedule:s,consent:consent(o,s),...gates,[gate]:false}),/gates_missing/);
});
test('zero setup and browser return are not paid',()=>{
 assert.equal(subscriptionAccess({nowMs:now,mode:'trial',trialEndsAtMs:end}).entitled,false);
 assert.deepEqual(subscriptionAccess({nowMs:now,mode:'trial',verifiedMandate:true,trialEndsAtMs:end}),{status:'trialing',entitled:true,paid:false});
 assert.equal(subscriptionAccess({nowMs:end,mode:'trial',verifiedMandate:true,trialEndsAtMs:end}).entitled,false);
 assert.equal(subscriptionAccess({nowMs:now,mode:'trial',verifiedMandate:true,trialEndsAtMs:end,providerCancelled:true}).paid,false);
 assert.equal(subscriptionAccess({nowMs:end,mode:'trial',verifiedPaidPeriodEndMs:end+10000}).paid,true);
});
test('reject invalid plans, amount, currency and mode',()=>{
 for(const change of [{plan:'weekly'},{amountMinor:0},{currency:'USD'},{mode:'auto'}])assert.throws(()=>subscriptionOffer({...base,plan:'monthly',mode:'trial',...change}));
});
test('SAST date boundary is provider date, not UTC date',()=>{
 const start=Date.parse('2026-12-06T23:00:00Z'),o=subscriptionOffer({...base,nowMs:start,plan:'annual',mode:'trial'});
 assert.equal(trialSchedule({offer:o,trialStartMs:start,providerBillingDate:'2026-12-14',providerEarliestChargeMs:start+TRIAL_MS,noticeDeliveredMs:start}).providerBillingDate,'2026-12-14');
});
