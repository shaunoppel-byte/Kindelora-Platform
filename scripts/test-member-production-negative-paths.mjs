import test from 'node:test';
import assert from 'node:assert/strict';
import {assertPublicCheckoutMode} from './member-checkout-status-contract.mjs';
const origin='https://kindelora.pages.dev';
async function probe(path,{method='GET',headers={},body}={}){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),10000);
 try{return await fetch(origin+path,{method,headers,body,signal:controller.signal,redirect:'error'});}
 finally{clearTimeout(timer);}
}
test('production member routes reject unsafe requests without creating accounts',async()=>{
 const expectedMode=process.env.KINDELORA_EXPECTED_IMMEDIATE_CHECKOUT_MODE;
 assert.ok(['disabled','configured'].includes(expectedMode),'expected commercial mode missing or invalid; obtain independently approved configuration');
 const ready=await probe('/api/member/registration-config');
 assert.equal(ready.status,200,'readiness endpoint failed');
 const config=await ready.json();
 assert.equal(config.available,true,'registration configuration is not ready');
 // No real email, password, valid Turnstile token, or customer data is ever submitted.
 const invalidOrigin=await probe('/api/member/registration-request',{
  method:'POST',headers:{origin:'https://untrusted.example','content-type':'application/json'},body:'{}'
 });
 assert.equal(invalidOrigin.status,403,'registration origin check must reject foreign origins');
 const malformed=await probe('/api/member/registration-request',{
  method:'POST',headers:{origin,'content-type':'application/json'},body:'{'
 });
 assert.equal(malformed.status,400,'registration must reject malformed JSON');
 const invalidDetails=await probe('/api/member/registration-request',{
  method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:'invalid',password:''})
 });
 assert.equal(invalidDetails.status,400,'registration must reject invalid details before Turnstile');
 const checkout=await probe('/api/plus/checkout');
 // The production route itself fails closed; no payment URL or payment is created.
 assert.equal(checkout.status,503,'GET checkout must never initiate payment');
 const checkoutBody=await checkout.text();
 assert.match(checkoutBody,/"error":"checkout_unavailable"/);
 assert.match(checkoutBody,/No payment was taken/);
 assert.doesNotMatch(checkoutBody,/payment_url|checkout_url|payfast\.co\.za\/eng\/process/i);
 const status=await probe('/api/plus/status');
 assert.equal(status.status,200,'public PLUS status endpoint unavailable');
 const payment=await status.json();
 assertPublicCheckoutMode(payment,expectedMode);
 console.info('PASS: live readiness and negative-path route guards; status agrees with declared configuration; no customer signup/payment attempted or authenticated checkout verified');
});
