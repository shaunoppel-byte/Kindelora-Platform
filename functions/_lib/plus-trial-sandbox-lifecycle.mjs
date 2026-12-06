// Offline sandbox lifecycle model. Not a provider adapter or entitlement source.
// Caller must supply independently verified, server-owned provider facts.
// Synthetic events are deliberately segregated from commercial payment records.
import {TRIAL_MS} from '../../group-subscription-trial.mjs';
const int=n=>Number.isSafeInteger(n)&&n>=0;
const ref=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(s);
const deny=reason=>({ok:false,reason,authorizesPayment:false,grantEntitlement:false});
export function initialSandboxLifecycle(reservation){
 if(!reservation||!/^trial-qa-[a-z0-9-]{8,80}$/.test(reservation.member_ref||'')||!ref(reservation.reference)||!['monthly','annual'].includes(reservation.plan)||!int(reservation.recurring_minor)||reservation.recurring_minor<500||!int(reservation.notice_ms)||!int(reservation.latest_activation_ms)||reservation.latest_activation_ms<=reservation.notice_ms||!int(reservation.earliest_charge_ms)||reservation.earliest_charge_ms<reservation.latest_activation_ms+TRIAL_MS||reservation.earliest_charge_ms-reservation.notice_ms<TRIAL_MS)return deny('invalid_reservation');
 return {ok:true,environment:'sandbox_fixture',reference:reservation.reference,plan:reservation.plan,amountMinor:reservation.recurring_minor,noticeMs:reservation.notice_ms,latestActivationMs:reservation.latest_activation_ms,earliestChargeMs:reservation.earliest_charge_ms,status:'reserved',mandateRef:null,trialStartMs:null,trialEndMs:null,cancelRequestedMs:null,cancelConfirmedMs:null,firstPaidMs:null,firstPaymentRef:null,events:[],authorizesPayment:false,grantEntitlement:false};
}
export function transitionSandboxLifecycle(state,event,nowMs){
 if(state?.ok!==true||state.environment!=='sandbox_fixture'||!Array.isArray(state.events)||!int(nowMs)||!event||event.environment!=='sandbox_fixture'||event.reference!==state.reference||!ref(event.eventRef)||!int(event.atMs)||event.atMs>nowMs||event.atMs<state.noticeMs||!['mandate','cancel_request','cancel_confirm','first_payment','expire'].includes(event.type))return deny('invalid_event');
 // The same event ID may be acknowledged only if the entire canonical event
 // payload matches. Do not treat a conflicting replay as a successful retry.
 const fingerprint=JSON.stringify([event.type,event.reference,event.atMs,event.mandateRef??null,event.paymentRef??null,event.amountMinor??null,event.plan??null,event.verified??null]);
 const previous=state.events.find(e=>e.id===event.eventRef);
 if(previous)return previous.fingerprint===fingerprint?{...state,duplicate:true}:deny('conflicting_replay');
 if(state.events.length>=100)return deny('event_limit');
 if(state.events.length&&event.atMs<state.events.at(-1).atMs)return deny('out_of_order_event');
 const next={...state,duplicate:false};
 switch(event.type){
  case 'mandate':
   if(event.verified!==true||!ref(event.mandateRef)||event.amountMinor!==0||event.plan!==state.plan||state.mandateRef!==null||!['reserved','cancel_pending','expired'].includes(state.status))return deny('mandate_invalid');
   next.mandateRef=event.mandateRef;
   if(state.status!=='reserved'||event.atMs>=state.latestActivationMs||event.atMs+TRIAL_MS>state.earliestChargeMs){
    // Late or already cancelled setup needs provider cancellation. Never grant
    // a shorter trial or claim cancellation from a local request alone.
    next.status='cancel_pending';next.cancelRequestedMs=state.cancelRequestedMs??nowMs;
   }else{
    next.status='trialing';next.trialStartMs=event.atMs;next.trialEndMs=event.atMs+TRIAL_MS;
   }break;
  case 'cancel_request':
   if(!['reserved','trialing','expired','paid'].includes(state.status)||state.cancelRequestedMs!==null)return deny('cancel_not_available');
   next.status='cancel_pending';next.cancelRequestedMs=event.atMs;break;
  case 'cancel_confirm':
   if(state.status!=='cancel_pending'||!state.mandateRef||event.mandateRef!==state.mandateRef||event.verified!==true||event.atMs<state.cancelRequestedMs)return deny('cancellation_unverified');
   next.status='cancelled';next.cancelConfirmedMs=event.atMs;break;
  case 'first_payment':
   if(!['trialing','expired'].includes(state.status)||state.cancelRequestedMs!==null||state.trialEndMs===null||state.firstPaidMs!==null||event.verified!==true||event.mandateRef!==state.mandateRef||!ref(event.paymentRef)||event.amountMinor!==state.amountMinor||event.plan!==state.plan||event.atMs<state.trialEndMs||event.atMs<state.earliestChargeMs)return deny('payment_requires_reconciliation');
   next.status='paid';next.firstPaidMs=event.atMs;next.firstPaymentRef=event.paymentRef;break;
  case 'expire':
   if(state.status==='reserved'&&event.atMs>=state.latestActivationMs)next.status='expired';
   else if(state.status==='trialing'&&event.atMs>=state.trialEndMs)next.status='expired';
   else return deny('not_expired');break;
 }
 return {...next,events:[...state.events,{id:event.eventRef,fingerprint,atMs:event.atMs}],authorizesPayment:false,grantEntitlement:false};
}
export function sandboxLifecycleSummary(state,nowMs){
 if(state?.ok!==true||state.environment!=='sandbox_fixture'||!int(nowMs))return deny('invalid_state');
 return {ok:true,environment:'sandbox_fixture',status:state.status,trialStarted:state.trialStartMs!==null,trialActive:state.trialStartMs!==null&&state.trialStartMs<=nowMs&&nowMs<state.trialEndMs&&['trialing','cancel_pending','cancelled'].includes(state.status),trialEndsAtMs:state.trialEndMs,providerCancellationConfirmed:state.cancelConfirmedMs!==null,firstPositivePaymentObserved:state.firstPaidMs!==null,paidRevenueMinor:null,commercialAccess:false,authorizesPayment:false,grantEntitlement:false};
}
