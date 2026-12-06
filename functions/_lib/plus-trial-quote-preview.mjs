// Read-only checkout comparison. Never issues a payable form, reserves a trial,
// sets a billing date, or treats a preview as a binding price or mandate.
import {resolvePlusPlan} from './plus-plan-contract.js';
import {issueTrustedSandboxFxQuote} from './payfast-sandbox-trusted-fx.js';
import {prepareLiveOrderFacts} from './payfast-live-order-preflight.js';
import {TERMS_VERSION} from '../../group-subscription-trial.mjs';
export async function previewTrialQuote({plan,memberId,reference,nowMs,fxEndpoint,fetchImpl=fetch}={}){
 const approved=resolvePlusPlan({plan});
 if(!approved.ok||!(/^[A-Za-z0-9_-]{8,128}$/.test(memberId||'')))return {ok:false,reason:'invalid_request'};
 const result=await issueTrustedSandboxFxQuote({plan,nowMs,fxEndpoint,fetchImpl,reference});
 if(!result.ok)return {ok:false,reason:'quote_unavailable'};
 const quote={...result.quote,environment:'live'};
 const facts=prepareLiveOrderFacts({plan,verifiedMemberId:memberId,reference,quote,nowMs});
 if(!facts.ok)return {ok:false,reason:'quote_unavailable'};
 const amount=facts.order.zarMinor;
 return {ok:true,previewOnly:true,authorizesPayment:false,trialCheckoutReady:false,plan,usdMinor:approved.usdMinor,currency:'ZAR',expiresAtMs:facts.order.quoteExpiresAtMs,
  immediate:{initialMinor:amount,recurringMinor:amount,frequency:plan==='monthly'?'3':'6'},
  trial:{initialMinor:0,recurringMinor:amount,trialDays:7,frequency:plan==='monthly'?'3':'6',termsVersion:TERMS_VERSION,billingDate:null},
  terms:{recurringConsentRequired:true,firstChargeAfterFullTrial:true,advanceNoticeDays:7,onlineCancellationRequired:true}};
}
