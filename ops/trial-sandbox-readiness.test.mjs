import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet,onRequest} from '../functions/api/member/trial-sandbox-readiness.js';
const owner='owner-fixture-123';
const req=()=>new Request('https://kindelora.pages.dev/api/member/trial-sandbox-readiness',{headers:{cookie:'kindelora_session='+'a'.repeat(64)}});
function fixture(id=owner,{missing='',alias=false}={}){
 let checks=0;
 const DB={prepare(sql){assert.match(sql,/SELECT m.id,m.email_normalized,m.email_verified_at/);return {bind(){return {async first(){return {id,email_verified_at:'2026-12-01'};}}}}}};
 const sandbox={prepare(sql){checks++;assert.match(sql,/^SELECT .* FROM kin_sandbox_trial_[a-z_]+ LIMIT 0$/);return {async all(){if(missing&&sql.includes(missing))throw Error('missing table');return {success:true,results:[]};}}}};
 const env={DB,PAYFAST_SANDBOX_DB:alias?DB:sandbox,FINANCE_OWNER_MEMBER_ID:owner,MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'p'.repeat(40),PAYFAST_TRIAL_SANDBOX_VAULT_KEY:'ab'.repeat(32),RESEND_API_KEY:'re_fixture',REGISTRATION_FROM_EMAIL:'test@example.invalid'};
 return {env,checks:()=>checks};
}
test('owner sees all column readiness without trial flag or provider call',async()=>{
 const x=fixture();const r=await onRequestGet({request:req(),env:x.env});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');const d=await r.json();assert.equal(x.checks(),7);assert.equal(d.schemaColumnsReady,true);assert.equal(d.exactDdlVerified,false);assert.equal(d.physicalIsolationExternallyAttested,false);assert.equal(d.customerTrialLive,false);assert.equal(d.hostedQaConfigurationReady,false);assert.equal(d.mailDelivered,false);assert.equal(d.vaultKeyConfigured,true);assert.equal(d.mailConfigurationPresent,true);assert.doesNotMatch(JSON.stringify(d),/re_fixture|test@example|abababab/);
});
test('partial schema explicitly fails readiness',async()=>{
 const x=fixture(owner,{missing:'kin_sandbox_trial_token_vault'});const d=await (await onRequestGet({request:req(),env:x.env})).json();assert.equal(d.schema.vault,false);assert.equal(d.schemaColumnsReady,false);assert.equal(d.hostedQaConfigurationReady,false);
});
test('no sandbox reads for anonymous, non-owner or wrong origin',async()=>{
 for(const [request,id] of [[new Request('https://kindelora.pages.dev/api/member/trial-sandbox-readiness'),owner],[req(),'other-member'],[new Request('https://example.invalid',{headers:{cookie:'kindelora_session='+'a'.repeat(64)}}),owner]]){
 const x=fixture(id);assert.equal((await onRequestGet({request,env:x.env})).status,404);assert.equal(x.checks(),0);
 }
});
test('shared binding fails closed; other methods unavailable',async()=>{
 const x=fixture(owner,{alias:true});const d=await (await onRequestGet({request:req(),env:x.env})).json();assert.equal(d.bindingObjectsDistinct,false);assert.equal(d.schemaColumnsReady,false);assert.equal(x.checks(),0);assert.equal(onRequest().status,405);
});
