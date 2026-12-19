// KINDELORA customer-journey contract. Trial and paid acquisition are separate.
import {selectPlusPlan} from './plus-pricing.mjs';
export const CARD_FREE_TRIAL_TERMS='kin-card-free-trial-v1';
export const TRIAL_DURATION_MS=7*24*60*60*1000;
export function validatePaidPlanSelection(input){
 if(typeof input!=='object'||input===null||Array.isArray(input)||Object.keys(input).length!==1||!Object.hasOwn(input,'plan'))throw Error('invalid_checkout_request');
 const plan=selectPlusPlan(input.plan);
 return Object.freeze({planId:input.plan,usdMinor:plan.usdMinor,payfastFrequency:plan.payfastFrequency,trialCapture:false,automaticTrialBilling:false});
}
export function validateCardFreeTrialClaim({verifiedEmailAddress,existingClaims,existingPaidMembership,existingOrder}={}){
 if(typeof verifiedEmailAddress!=='string'||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(verifiedEmailAddress))throw Error('verified_email_required');
 if(existingPaidMembership===true||existingOrder===true)throw Error('trial_not_eligible');
 if(!Array.isArray(existingClaims))throw Error('trial_history_unavailable');
 if(existingClaims.length>0)throw Error('trial_already_claimed');
 return Object.freeze({durationMs:TRIAL_DURATION_MS,termsVersion:CARD_FREE_TRIAL_TERMS,cardDetailsRequired:false,automaticBilling:false,voluntaryPaidElection:true});
}
export function assertPayFastRedirectContract(redirect){
 if(!redirect||redirect.method!=='POST'||redirect.action!=='https://www.payfast.co.za/eng/process'||!redirect.fields||typeof redirect.fields!=='object')throw Error('invalid_payfast_redirect');
 if(redirect.fields.subscription_type!==undefined&&redirect.fields.subscription_type!==1)throw Error('invalid_subscription_type');
 if(redirect.fields.amount===undefined||redirect.fields.recurring_amount===undefined||redirect.fields.signature===undefined)throw Error('incomplete_payfast_redirect');
 if(!/^[a-f0-9]{32}$/.test(redirect.fields.signature))throw Error('invalid_payfast_signature');
 return true;
}
