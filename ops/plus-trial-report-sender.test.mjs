import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHash,createHmac} from 'node:crypto';
import {inspectReportTransportEnvelope} from './plus-trial-report-transport.mjs';
const code=readFileSync(new URL('./payfast-report-sender/Code.gs',import.meta.url),'utf8');
const manifest=JSON.parse(readFileSync(new URL('./payfast-report-sender/appsscript.json',import.meta.url),'utf8'));
const key='ab'.repeat(32),nonce='cd'.repeat(16);
const signedBytes=b=>Array.from(b,v=>v>127?v-256:v);
function fixture({enabled=true,status=200,response,secret=key}={}){
 let calls=[];
 const ctx=vm.createContext({Utilities:{newBlob:s=>({getBytes:()=>signedBytes(Buffer.from(s))}),DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(a,b)=>signedBytes(createHash(a).update(Buffer.from(b)).digest()),computeHmacSha256Signature:(b,k)=>signedBytes(createHmac('sha256',Buffer.from(k)).update(Buffer.from(b)).digest()),getUuid:()=>nonce},PropertiesService:{getScriptProperties:()=>({getProperty:k=>k==='KIN_REPORT_PROBE_ENABLED'?String(enabled):secret})},UrlFetchApp:{fetch:(u,o)=>{calls.push({u,o});return {getResponseCode:()=>status,getContentText:()=>JSON.stringify(response??{accepted:true,duplicate:false,providerAuthenticated:false,coverageVerified:false,timezoneVerified:false,verified:false,grantEntitlement:false})};}},console:{log:()=>{}}});
 vm.runInContext(code,ctx);return {ctx,calls};
}
test('sender uses only external-request scope and no mailbox or customer access',()=>{assert.deepEqual(manifest.oauthScopes,['https://www.googleapis.com/auth/script.external_request']);assert.doesNotMatch(code,/Gmail|MailApp|DriveApp|Attachments/);});
test('synthetic signed probe interoperates with reviewed WebCrypto verifier',async()=>{const {ctx}=fixture();const now=Date.now();const r=vm.runInContext('kinSignedProbeRequest('+JSON.stringify(key)+','+now+','+JSON.stringify(nonce)+')',ctx);const bytes=Uint8Array.from(r.payload,v=>v&255);const e={manifest:JSON.parse(r.headers['x-kin-report-manifest']),signature:r.headers['x-kin-report-signature']};const verified=await inspectReportTransportEnvelope({envelope:e,report:bytes,secret:Uint8Array.from(Buffer.from(key,'hex')),nowMs:now,consumeNonce:async()=>true});assert.equal(verified.transportAuthenticated,true);assert.equal(verified.grantEntitlement,false);assert.equal(new TextDecoder().decode(bytes).trim(),'Date,Type,Sign,Currency,Gross,M Payment ID,PF Payment ID');assert.equal(r.followRedirects,false);assert.equal(r.validateHttpsCertificates,true);});
test('disabled and malformed key cannot submit; fixed URL and response checks fail closed',()=>{for(const opts of [{enabled:false},{secret:'bad'},{status:404},{response:{accepted:true,verified:true}}]){const {ctx,calls}=fixture(opts);const r=vm.runInContext('runKinSyntheticReportProbe()',ctx);assert.equal(r.ok,false);if(opts.enabled===false||opts.secret)assert.equal(calls.length,0);}const {ctx,calls}=fixture();const r=vm.runInContext('runKinSyntheticReportProbe()',ctx);assert.equal(r.ok,true);assert.equal(calls.length,1);assert.equal(calls[0].u,'https://kindelora.pages.dev/api/payfast/trial-report-intake');assert.equal(r.providerAuthenticated,false);});

test('synthetic-only probe does not request mailbox services and refuses unexpected entitlement response',()=>{const {ctx,calls}=fixture({response:{accepted:true,duplicate:false,providerAuthenticated:false,coverageVerified:false,timezoneVerified:false,verified:false,grantEntitlement:true}});assert.equal(vm.runInContext('runKinSyntheticReportProbe()',ctx).ok,false);assert.equal(calls.length,1);assert.deepEqual(Object.keys(calls[0].o.headers).sort(),['x-kin-report-manifest','x-kin-report-signature']);assert.equal(Buffer.from(calls[0].o.payload).toString('utf8'),'Date,Type,Sign,Currency,Gross,M Payment ID,PF Payment ID\n');});
