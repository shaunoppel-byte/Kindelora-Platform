// Retired: KINDELORA's only new trial is the card-free complimentary pass.
// Preserve this fail-closed compatibility endpoint for cached clients. No DB,
// quote, notice, mandate or payment-provider access is permitted here.
import {reply} from './_auth.js';
const headers={'cache-control':'private, no-store','vary':'Cookie'};
export const onRequestGet=()=>reply({ok:true,trialAvailable:false,immediateOptionUnchanged:true},200,headers);
export const onRequestPost=()=>reply({ok:false,reason:'trial_checkout_retired',environment:'live',grantEntitlement:false},410,headers);
