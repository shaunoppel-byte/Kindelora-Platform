// Group subscription offer contract. Pure server-side calculations; no DB writes,
// network, signing or charging. Inputs must be server-owned persisted quote facts.
export const TRIAL_MS=7*24*60*60*1000;
export const TERMS_VERSION='oppel-trial-v1-2026-12-06';
const SAST_MS=2*60*60*1000;
const planOK=p=>p==='monthly'||p==='annual';
const modeOK=m=>m==='trial'||m==='immediate';
const timeOK=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000-TRIAL_MS-SAST_MS;
const amountOK=n=>Number.isSafeInteger(n)&&n>0&&n<=100000000;
const dateSA=ms=>new Date(ms+SAST_MS).toISOString().slice(0,10);
const money=n=>(n/100).toFixed(2);
const require=(ok,msg)=>{if(!ok)throw new Error(msg);};
export function subscriptionChoices({trialReleaseReady=false}={}){
 return [{mode:'immediate',label:'Subscribe now',available:true},{mode:'trial',label:'Start 7-day free trial',available:trialReleaseReady===true}];
}
export function subscriptionOffer({plan,mode,amountMinor,currency,quoteRef,memberRef,nowMs,trialReleaseReady=false}={}){
 require(planOK(plan)&&modeOK(mode),'invalid_selection');
 require(amountOK(amountMinor)&&currency==='ZAR','invalid_server_quote');
 require(typeof quoteRef==='string'&&quoteRef.length>0&&quoteRef.length<=128&&typeof memberRef==='string'&&memberRef.length>0&&memberRef.length<=128&&timeOK(nowMs),'invalid_quote_identity');
 require(mode!=='trial'||trialReleaseReady===true,'trial_not_released');
 return Object.freeze({plan,mode,quoteRef,memberRef,currency,initialMinor:mode==='trial'?0:amountMinor,recurringMinor:amountMinor,trialDays:mode==='trial'?7:0,frequency:plan==='monthly'?'3':'6',termsVersion:TERMS_VERSION,quotedAtMs:nowMs});
}
// Trusted server evidence only. A provider date by itself does not prove a
// seven-day no-charge window. A separate verified scheduling adapter is required.
export function trialSchedule({offer,trialStartMs,providerBillingDate,providerEarliestChargeMs,noticeDeliveredMs}={}){
 require(offer?.mode==='trial'&&offer.trialDays===7&&offer.initialMinor===0&&offer.termsVersion===TERMS_VERSION&&planOK(offer.plan)&&offer.currency==='ZAR'&&amountOK(offer.recurringMinor),'invalid_trial_offer');
 require(timeOK(trialStartMs)&&timeOK(providerEarliestChargeMs)&&timeOK(noticeDeliveredMs)&&timeOK(offer.quotedAtMs)&&trialStartMs>=offer.quotedAtMs&&noticeDeliveredMs>=offer.quotedAtMs&&noticeDeliveredMs<=trialStartMs,'invalid_trial_timing');
 const trialEndsAtMs=trialStartMs+TRIAL_MS;
 require(providerEarliestChargeMs>=trialEndsAtMs&&providerEarliestChargeMs-noticeDeliveredMs>=TRIAL_MS,'premature_charge_or_notice');
 require(providerBillingDate===dateSA(providerEarliestChargeMs)&&/^\d{4}-\d{2}-\d{2}$/.test(providerBillingDate),'unverified_billing_date');
 return Object.freeze({trialStartMs,trialEndsAtMs,providerBillingDate,providerEarliestChargeMs,noticeDeliveredMs});
}
export function consentMatches({offer,schedule,consent}={}){
 if(!offer||!consent||consent.explicit!==true||consent.termsVersion!==offer.termsVersion||!timeOK(consent.acceptedAtMs)||consent.acceptedAtMs<offer.quotedAtMs)return false;
 for(const k of ['quoteRef','memberRef','plan','mode','currency','initialMinor','recurringMinor'])if(consent[k]!==offer[k])return false;
 if(offer.mode==='trial'){
  if(!schedule||consent.acceptedAtMs>schedule.noticeDeliveredMs)return false;
  for(const k of ['trialStartMs','trialEndsAtMs','providerBillingDate','providerEarliestChargeMs'])if(consent[k]!==schedule[k])return false;
 }
 return true;
}
export function trialPayFastFields({offer,schedule,consent,releaseReady=false,providerScheduleVerified=false,reservationVerified=false,noticeDeliveryVerified=false}={}){
 require(releaseReady===true&&providerScheduleVerified===true&&reservationVerified===true&&noticeDeliveryVerified===true,'trial_release_gates_missing');
 const checked=trialSchedule({offer,...schedule});
 require(consentMatches({offer,schedule:checked,consent}),'trial_consent_mismatch');
 return Object.freeze({amount:'0.00',subscription_type:'1',billing_date:checked.providerBillingDate,recurring_amount:money(offer.recurringMinor),frequency:offer.frequency,cycles:'0'});
}
// This only classifies already authenticated, provider-verified server facts.
// Trial users are never counted as paid; browser return is not a verified mandate.
export function subscriptionAccess({nowMs,mode,verifiedMandate=false,trialEndsAtMs,providerCancelled=false,cancelPending=false,verifiedPaidPeriodEndMs}={}){
 require(timeOK(nowMs)&&modeOK(mode),'invalid_access_facts');
 if(timeOK(verifiedPaidPeriodEndMs)&&nowMs<verifiedPaidPeriodEndMs)return {status:'paid',entitled:true,paid:true};
 if(mode==='trial'&&verifiedMandate===true&&timeOK(trialEndsAtMs)&&nowMs<trialEndsAtMs)return {status:cancelPending===true?'trial_cancel_pending':providerCancelled===true?'trial_cancelled':'trialing',entitled:true,paid:false};
 return {status:cancelPending===true?'cancel_pending':providerCancelled===true?'cancelled':mode==='trial'&&verifiedMandate===true?'trial_expired':'pending',entitled:false,paid:false};
}
