// Owner-only read-only runtime audit. No schema writes, no customer rows and
// no provider call. Distinct binding objects do NOT prove physical isolation.
import {reply,ready,member} from './_auth.js';
import {sandboxHostedReady} from '../../_lib/plus-trial-hosted-sandbox.mjs';
const schemaChecks=Object.freeze({
 reservations:'SELECT member_ref,reference,quote_ref,plan,recurring_minor,terms_version,accepted_ms,notice_ms,notice_ref,latest_activation_ms,earliest_charge_ms,billing_date FROM kin_sandbox_trial_reservations LIMIT 0',
 events:'SELECT event_ref,trial_reference,sequence,event_type,observed_ms,payload_json,mandate_ref,payment_ref FROM kin_sandbox_trial_events LIMIT 0',
 evidence:'SELECT provider_payment_ref,trial_reference,merchant_id,amount_minor,mandate_digest,billing_date,classification,fingerprint,observed_ms FROM kin_sandbox_trial_provider_evidence LIMIT 0',
 offers:'SELECT quote_ref,trial_reference,member_ref,owner_subject,plan,usd_minor,zar_minor,issued_ms,expires_ms FROM kin_sandbox_trial_offers LIMIT 0',
 vault:'SELECT trial_reference,merchant_id,mandate_digest,sealed_token,observed_ms FROM kin_sandbox_trial_token_vault LIMIT 0',
 handoffs:'SELECT trial_reference,issued_ms FROM kin_sandbox_trial_hosted_handoffs LIMIT 0',
 notices:'SELECT quote_ref,owner_subject,recipient_digest,accepted_ms,provider_id,delivered_ms FROM kin_sandbox_trial_notices LIMIT 0',
 cancellation:'SELECT trial_reference,requested_ms,confirmed_ms FROM kin_sandbox_trial_cancel_requests LIMIT 0'
});
const flags=['PAYFAST_TRIAL_SANDBOX_HOSTED_ENABLED','PAYFAST_TRIAL_SANDBOX_RESERVATION_ENABLED','PAYFAST_TRIAL_SANDBOX_ITN_ENABLED','PAYFAST_TRIAL_SANDBOX_DB_IDENTITY_VERIFIED'];
export async function onRequestGet({request,env}={}){
 const unavailable=()=>reply({ok:false,reason:'sandbox_readiness_unavailable'},404);
 try{
  if(!request||!ready(env)||new URL(request.url).origin!=='https://kindelora.pages.dev'||!env.FINANCE_OWNER_MEMBER_ID)return unavailable();
  const user=await member(request,env);
  if(!user||user.id!==env.FINANCE_OWNER_MEMBER_ID||user.id.startsWith('wellbeing-prod-qa-'))return unavailable();
  const db=env.PAYFAST_SANDBOX_DB,distinct=!!db&&db!==env.DB&&typeof db.prepare==='function';
  const schema=Object.fromEntries(Object.keys(schemaChecks).map(k=>[k,false]));
  if(distinct){
   for(const [name,sql] of Object.entries(schemaChecks)){
    try{const r=await db.prepare(sql).all();schema[name]=r?.success===true&&Array.isArray(r.results)&&r.results.length===0;}catch{/* report boolean only */}
   }
  }
  const schemaColumnsReady=Object.values(schema).every(Boolean);
  return reply({ok:true,environment:'sandbox',bindingObjectsDistinct:distinct,physicalIsolationExternallyAttested:env.PAYFAST_TRIAL_SANDBOX_DB_IDENTITY_VERIFIED==='true',schema,schemaColumnsReady,exactDdlVerified:false,flags:Object.fromEntries(flags.map(k=>[k,env[k]==='true'])),vaultKeyConfigured:/^[a-fA-F0-9]{64}$/.test(env.PAYFAST_TRIAL_SANDBOX_VAULT_KEY||''),mailConfigurationPresent:typeof env.RESEND_API_KEY==='string'&&env.RESEND_API_KEY.startsWith('re_')&&typeof env.REGISTRATION_FROM_EMAIL==='string'&&!!env.REGISTRATION_FROM_EMAIL.trim(),hostedQaConfigurationReady:schemaColumnsReady&&sandboxHostedReady(env),customerTrialLive:false,providerContacted:false,mailDelivered:false});
 }catch{return reply({ok:false,reason:'sandbox_readiness_unavailable'},503);}
}
export const onRequest=()=>reply({ok:false,reason:'method_not_allowed'},405,{allow:'GET'});
