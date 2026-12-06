import test from 'node:test';
import assert from 'node:assert/strict';
import {initialSandboxLifecycle,transitionSandboxLifecycle,sandboxLifecycleSummary} from '../functions/_lib/plus-trial-sandbox-lifecycle.mjs';
const DAY=86400000,now=Date.parse('2026-12-06T10:00:00Z'),bill=now+8*DAY;
const make=(plan='monthly')=>initialSandboxLifecycle({member_ref:'trial-qa-fixture-123',reference:'kin_trial_test_123',plan,recurring_minor:plan==='monthly'?16182:161982,notice_ms:now,latest_activation_ms:now+600000,earliest_charge_ms:bill});
const event=(type,atMs=now,extras={})=>({environment:'sandbox_fixture',reference:'kin_trial_test_123',eventRef:'event_'+type+'_123',type,atMs,...extras});
const mandate=(s,atMs=now,extras={})=>event('mandate',atMs,{verified:true,mandateRef:'mandate_test_123',amountMinor:0,plan:s.plan,...extras});
const pay=(s,atMs=bill,extras={})=>event('first_payment',atMs,{verified:true,mandateRef:'mandate_test_123',paymentRef:'payment_test_123',amountMinor:s.amountMinor,plan:s.plan,...extras});
const step=(s,e,t=e.atMs)=>transitionSandboxLifecycle(s,e,t);
for(const plan of ['monthly','annual'])test(plan+' zero setup, full seven-day trial, then exact positive payment',()=>{
 let s=make(plan);assert.equal(s.status,'reserved');s=step(s,mandate(s));assert.equal(s.status,'trialing');assert.equal(s.trialEndMs-now,7*DAY);
 let summary=sandboxLifecycleSummary(s,now+DAY);assert.equal(summary.trialActive,true);assert.equal(summary.firstPositivePaymentObserved,false);assert.equal(summary.commercialAccess,false);
 assert.equal(step(s,pay(s,bill-1)).ok,false);
 s=step(s,event('expire',now+7*DAY));assert.equal(s.status,'expired');
 s=step(s,pay(s));assert.equal(s.status,'paid');summary=sandboxLifecycleSummary(s,bill);assert.equal(summary.firstPositivePaymentObserved,true);assert.equal(summary.paidRevenueMinor,null);assert.equal(summary.grantEntitlement,false);
});
test('late mandate enters cancellation pending, never activates trial',()=>{
 let s=make();s=step(s,mandate(s,now+600000));assert.equal(s.status,'cancel_pending');assert.equal(s.trialStartMs,null);assert.equal(sandboxLifecycleSummary(s,now+600000).trialActive,false);
});
test('cancel before mandate then late callback must remain pending until confirmation',()=>{
 let s=make();s=step(s,event('cancel_request'));s=step(s,mandate(s,now+1));assert.equal(s.status,'cancel_pending');assert.equal(s.trialStartMs,null);
 assert.equal(step(s,event('cancel_confirm',now+2,{verified:false,mandateRef:s.mandateRef})).ok,false);
 s=step(s,event('cancel_confirm',now+2,{verified:true,mandateRef:s.mandateRef}));assert.equal(s.status,'cancelled');assert.equal(sandboxLifecycleSummary(s,now+2).providerCancellationConfirmed,true);
});
test('cancel during trial retains trial access only through promised expiry; payment requires reconciliation',()=>{
 let s=make();s=step(s,mandate(s));s=step(s,event('cancel_request',now+DAY));
 assert.equal(step(s,pay(s)).ok,false);assert.equal(sandboxLifecycleSummary(s,now+DAY).providerCancellationConfirmed,false);
 s=step(s,event('cancel_confirm',now+DAY+1,{verified:true,mandateRef:s.mandateRef}));assert.equal(sandboxLifecycleSummary(s,now+2*DAY).trialActive,true);assert.equal(sandboxLifecycleSummary(s,now+7*DAY).trialActive,false);assert.equal(step(s,pay(s)).ok,false);
});
test('unverified, wrong plan or positive mandate rejected',()=>{
 const s=make();for(const extra of [{verified:false},{plan:'annual'},{amountMinor:1}])assert.equal(step(s,mandate(s,now,extra)).ok,false);
});
test('zero or wrong first payment and wrong mandate or unverified receipt rejected',()=>{
 let s=make();s=step(s,mandate(s));for(const extra of [{amountMinor:0},{amountMinor:1},{plan:'annual'},{mandateRef:'mandate_wrong_123'},{verified:false}])assert.equal(step(s,pay(s,bill,extra)).ok,false);
});
test('exact replay idempotent and conflicting replay rejected',()=>{
 let s=make();const e=mandate(s);s=step(s,e);assert.equal(step(s,e).duplicate,true);assert.equal(step(s,{...e,amountMinor:1}).ok,false);
});
test('expiry and out-of-order events fail closed; foreign and live event rejected',()=>{
 let s=make();assert.equal(step(s,event('expire',now+1)).ok,false);s=step(s,mandate(s,now+2));
 assert.equal(step(s,event('cancel_request',now+1)).ok,false);assert.equal(step(s,event('cancel_request',now+3,{reference:'other_ref_123'})).ok,false);assert.equal(step(s,event('cancel_request',now+3,{environment:'live'})).ok,false);
});
test('expired reservation cannot be activated by late setup',()=>{
 let s=make();s=step(s,event('expire',now+600000));s=step(s,mandate(s,now+600001));assert.equal(s.status,'cancel_pending');assert.equal(s.trialStartMs,null);
});
