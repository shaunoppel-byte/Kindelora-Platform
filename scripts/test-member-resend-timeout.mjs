import assert from 'node:assert/strict';
import {sendRegistrationVerification} from '../functions/_lib/member-verification-delivery.js';
const env={PUBLIC_REGISTRATION_ENABLED:'true',RESEND_API_KEY:'re_test_only',REGISTRATION_FROM_EMAIL:'KINDELORA <verify@example.com>'};
const args={email:'member@example.com',token:'a'.repeat(64),origin:'https://kindelora.pages.dev'};
const previous=globalThis.fetch;
try {
 let invoked=false;
 globalThis.fetch=async(url,options)=>{
  invoked=true;assert.equal(url,'https://api.resend.com/emails');assert.ok(options.signal instanceof AbortSignal);assert.equal(options.method,'POST');
  const body=JSON.parse(options.body),link=args.origin+'/plus-account.html?verify='+args.token;
  assert.equal(body.from,env.REGISTRATION_FROM_EMAIL);
  assert.deepEqual(body.to,[args.email]);
  assert.equal(body.subject,'Verify your KINDELORA email');
  assert.ok(body.text.includes(link)&&body.text.includes('15 minutes')&&body.text.includes('ignore this email'));
  assert.ok(body.html.includes('Verify My Email')&&body.html.includes('expires in 15 minutes')&&body.html.includes('KINDELORA logo'));
  assert.equal((body.html.match(new RegExp('href="'+link.replace(/[?]/g,'\\?')+'"','g'))||[]).length,2);
  assert.ok(body.html.includes('src="'+args.origin+'/assets/email/kindelora-brand-mark.png"'));
  assert.equal((body.html.match(/<img\b/g)||[]).length,1);
  assert.doesNotMatch(body.html,/<script|<form|data:|src="https:\/\/(?!kindelora\.pages\.dev\/)/i);
  assert.ok(!body.html.includes(args.email)&&!body.html.includes(env.RESEND_API_KEY));
  return {ok:true,json:async()=>({id:'test_message_id'})};
 };
 assert.deepEqual(await sendRegistrationVerification(env,args),{accepted:true});assert.equal(invoked,true);
 invoked=false;await assert.rejects(()=>sendRegistrationVerification(env,{...args,origin:'https://example.com'}),/Untrusted/);assert.equal(invoked,false);
 await assert.rejects(()=>sendRegistrationVerification(env,{...args,token:'invalid'}),/Invalid/);assert.equal(invoked,false);
 globalThis.fetch=async()=>{throw new DOMException('Timeout','TimeoutError')};
 await assert.rejects(()=>sendRegistrationVerification(env,args),/Timeout/);
 globalThis.fetch=async()=>({ok:false});
 await assert.rejects(()=>sendRegistrationVerification(env,args),/delivery failed/);
} finally {globalThis.fetch=previous}
console.log('PASS: Resend bounded delivery and provider failure remain fail-closed');
