import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validatePaidPlanSelection,validateCardFreeTrialClaim,assertPayFastRedirectContract,CARD_FREE_TRIAL_TERMS,TRIAL_DURATION_MS} from '../functions/_lib/payfast-cardfree-journey-contract.mjs';
test('paid plans retain approved prices and trial capture remains disabled',()=>{
 assert.deepEqual(validatePaidPlanSelection({plan:'monthly'}),{planId:'monthly',usdMinor:899,payfastFrequency:3,trialCapture:false,automaticTrialBilling:false});
 assert.deepEqual(validatePaidPlanSelection({plan:'annual'}),{planId:'annual',usdMinor:8999,payfastFrequency:6,trialCapture:false,automaticTrialBilling:false});
 for(const b of [null,{},[],{plan:'daily'},{plan:'monthly',amount:1}])assert.throws(()=>validatePaidPlanSelection(b));
});
test('one card-free trial is cardless and never creates payment instructions',()=>{
 const claim=validateCardFreeTrialClaim({verifiedEmailAddress:'member@example.com',existingClaims:[]});
 assert.equal(claim.durationMs,TRIAL_DURATION_MS);assert.equal(claim.termsVersion,CARD_FREE_TRIAL_TERMS);
 assert.equal(claim.cardDetailsRequired,false);assert.equal(claim.automaticBilling,false);assert.equal(claim.voluntaryPaidElection,true);
 for(const b of [{verifiedEmailAddress:'not-email',existingClaims:[]},{verifiedEmailAddress:'member@example.com',existingClaims:['old']},{verifiedEmailAddress:'member@example.com',existingClaims:[],existingPaidMembership:true},{verifiedEmailAddress:'member@example.com',existingClaims:[],existingOrder:true}])assert.throws(()=>validateCardFreeTrialClaim(b));
});
test('retired live trial route and checkout contain no card capture mandates',()=>{
 const trial=readFileSync(new URL('../functions/api/member/trial-live-checkout.js',import.meta.url),'utf8');
 assert.match(trial,/trial_checkout_retired/);assert.doesNotMatch(trial,/m_payment_id|billing_date|card_number|bank_account|merchant_passphrase/);
 const checkout=readFileSync(new URL('../plus-checkout.js',import.meta.url),'utf8');
 assert.doesNotMatch(checkout,/trialCapture|billing_date|card_number|expiry|cvv|mandate|bank|debit/i);
});
test('PayFast paid redirect contract rejects incomplete or bank-capture trial redirects',()=>{
 const redirect={method:'POST',action:'https://www.payfast.co.za/eng/process',fields:{amount:'8.99',recurring_amount:'8.99',signature:'a'.repeat(32),subscription_type:1}};
 assert.equal(assertPayFastRedirectContract(redirect),true);
 for(const r of [null,{method:'GET',action:'https://example.invalid',fields:{}},{method:'POST',action:'https://www.payfast.co.za/eng/process',fields:{amount:'8.99',recurring_amount:'8.99',signature:'bad'}},{method:'POST',action:'https://www.payfast.co.za/eng/process',fields:{amount:'8.99',recurring_amount:'8.99',signature:'a'.repeat(32),subscription_type:0}}])assert.throws(()=>assertPayFastRedirectContract(r));
});
