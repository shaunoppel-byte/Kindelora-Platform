// Sandbox-only candidate. All quote and identity inputs are server-owned.
// Date-only billing must not charge before seven full days after the latest
// permitted activation. Actual PayFast cutoff and late-mandate cancellation
// must be verified before exposing this flow to customers.
import {TRIAL_MS,TERMS_VERSION} from '../../group-subscription-trial.mjs';
import {signPayfastForm} from './payfast-form-signature.mjs';
const DAY=86400000,OFFSET=7200000;
const deny=reason=>({ok:false,reason,authorizesPayment:false});
const int=n=>Number.isSafeInteger(n)&&n>=0;
const ref=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(s);
export function sandboxTrialOffer({quote,memberRef,reference,nowMs}={}){
 if(!quote||quote.environment!=='sandbox'||quote.source!=='server_verified'||!['monthly','annual'].includes(quote.plan)||quote.usdMinor!==(quote.plan==='monthly'?899:8999)||quote.settlementCurrency!=='ZAR'||!int(quote.zarMinor)||quote.zarMinor<500||quote.zarMinor>100000000||!ref(quote.fxReference)||!ref(reference)||!ref(memberRef)||!int(nowMs)||nowMs>4102444800000||!int(quote.issuedAtMs)||!int(quote.expiresAtMs)||quote.issuedAtMs>nowMs||quote.expiresAtMs<=nowMs||quote.expiresAtMs-quote.issuedAtMs>600000)return deny('invalid_quote');
 // Earliest possible time on chosen SAST billing date is midnight. Round
 // upward, never downward. Do not equate this date with the trial expiry.
 const latestActivationMs=quote.expiresAtMs;
 const earliestChargeMs=Math.ceil((latestActivationMs+TRIAL_MS+OFFSET)/DAY)*DAY-OFFSET;
 const billingDate=new Date(earliestChargeMs+OFFSET).toISOString().slice(0,10);
 return {ok:true,environment:'sandbox',memberRef,reference,quoteRef:quote.fxReference,plan:quote.plan,usdMinor:quote.usdMinor,currency:'ZAR',initialMinor:0,recurringMinor:quote.zarMinor,trialDays:7,termsVersion:TERMS_VERSION,quotedAtMs:quote.issuedAtMs,latestActivationMs,earliestChargeMs,billingDate,frequency:quote.plan==='monthly'?'3':'6',authorizesPayment:false};
}
export function sandboxConsentMatches(offer,consent,notice,nowMs){
 if(!offer?.ok||offer.environment!=='sandbox'||!consent||consent.explicit!==true||!int(nowMs)||!int(consent.acceptedAtMs)||consent.acceptedAtMs<offer.quotedAtMs||consent.acceptedAtMs>nowMs||nowMs>=offer.latestActivationMs)return false;
 for(const k of ['memberRef','reference','quoteRef','plan','currency','initialMinor','recurringMinor','trialDays','termsVersion','billingDate','earliestChargeMs','latestActivationMs'])if(consent[k]!==offer[k])return false;
 // Synthetic fixture evidence only. A real mail delivery adapter is not yet wired.
 return notice?.environment==='sandbox'&&notice?.verified===true&&notice.reference===offer.reference&&notice.billingDate===offer.billingDate&&notice.recurringMinor===offer.recurringMinor&&int(notice.deliveredAtMs)&&notice.deliveredAtMs>=consent.acceptedAtMs&&notice.deliveredAtMs<=nowMs&&offer.earliestChargeMs-notice.deliveredAtMs>=TRIAL_MS&&ref(notice.evidenceRef);
}
export async function reserveSandboxTrial({db,productionDb,env,quote,memberRef,reference,consent,notice,nowMs}={}){
 if(env?.PAYFAST_TRIAL_SANDBOX_RESERVATION_ENABLED!=='true'||env?.PAYFAST_SANDBOX_ISOLATED_DB_ENABLED!=='true'||!db||!productionDb||db===productionDb||db!==env.PAYFAST_SANDBOX_DB)return deny('sandbox_disabled');
 // Restrict initial implementation to reserved synthetic identities.
 if(!/^trial-qa-[a-z0-9-]{8,80}$/.test(memberRef||''))return deny('synthetic_identity_required');
 const offer=sandboxTrialOffer({quote,memberRef,reference,nowMs});
 if(!sandboxConsentMatches(offer,consent,notice,nowMs))return deny('consent_or_notice_invalid');
 try{
  const result=await db.prepare("INSERT INTO kin_sandbox_trial_reservations (member_ref,reference,quote_ref,plan,recurring_minor,terms_version,accepted_ms,notice_ms,notice_ref,latest_activation_ms,earliest_charge_ms,billing_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING").bind(memberRef,reference,offer.quoteRef,offer.plan,offer.recurringMinor,offer.termsVersion,consent.acceptedAtMs,notice.deliveredAtMs,notice.evidenceRef,offer.latestActivationMs,offer.earliestChargeMs,offer.billingDate).run();
  if(result?.success!==true||result.meta?.changes!==1)return deny('reservation_unavailable');
  const stored=await db.prepare("SELECT member_ref,reference,quote_ref,plan,recurring_minor,terms_version,accepted_ms,notice_ms,notice_ref,latest_activation_ms,earliest_charge_ms,billing_date FROM kin_sandbox_trial_reservations WHERE reference=? AND member_ref=?").bind(reference,memberRef).first();
  const expected={member_ref:memberRef,reference,quote_ref:offer.quoteRef,plan:offer.plan,recurring_minor:offer.recurringMinor,terms_version:offer.termsVersion,accepted_ms:consent.acceptedAtMs,notice_ms:notice.deliveredAtMs,notice_ref:notice.evidenceRef,latest_activation_ms:offer.latestActivationMs,earliest_charge_ms:offer.earliestChargeMs,billing_date:offer.billingDate};
  if(!stored||Object.keys(expected).some(k=>stored[k]!==expected[k]))return deny('reservation_readback_failed');
  return {ok:true,environment:'sandbox',reference,offer,stored:true,authorizesPayment:false};
 }catch{return deny('reservation_unavailable');}
}
// Only offline fixture credentials allowed: never return a usable provider
// form for a real merchant until the sandbox callback and cancellation exist.
export function sandboxTrialFixtureDescriptor({reservation,nowMs}={}){
 const o=reservation?.offer;
 if(reservation?.ok!==true||reservation.environment!=='sandbox'||reservation.stored!==true||!o?.ok||!int(nowMs)||nowMs>=o.latestActivationMs||nowMs<o.quotedAtMs)return deny('reservation_invalid');
 const fields={merchant_id:'10000000',merchant_key:'fixture-not-a-merchant',m_payment_id:o.reference,amount:'0.00',item_name:'KINDELORA trial fixture',subscription_type:'1',billing_date:o.billingDate,recurring_amount:(o.recurringMinor/100).toFixed(2),frequency:o.frequency,cycles:'0'};
 return {ok:true,environment:'sandbox_fixture',fields:{...fields,signature:signPayfastForm(fields,'fixture-not-a-passphrase')},authorizesPayment:false,submissionEnabled:false};
}
