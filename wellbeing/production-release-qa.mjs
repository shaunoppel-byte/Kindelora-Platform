// Read-only production regression and entitlement verification. No login, checkout POST or account writes.
import assert from 'node:assert/strict';
import {verifyCombined} from './authenticated-release-probe.mjs';
import {finalDrafts} from './final-draft-register.mjs';
const origin='https://kindelora.pages.dev';
const free=process.env.QA_PROD_FREE_SESSION,plus=process.env.QA_PROD_PLUS_SESSION;
const ua='KINDELORA-QA/1.0 (+https://kindelora.pages.dev)';
async function get(path,token){
 const headers={'User-Agent':ua};if(token)headers.Cookie='kindelora_session='+token;
 const r=await fetch(origin+path,{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
 assert.match(r.headers.get('cache-control')||'',/no-store/i);
 return {status:r.status,body:await r.json()};
}
export async function publicRegression(){
 const registration=await get('/api/member/registration-config');
 const login=await get('/api/member/login-readiness');
 const anonymous=await get('/api/member/me');
 const checkout=await get('/api/plus/checkout');
 const commercial=await get('/api/plus/status');
 assert.equal(commercial.status,200);assert.equal(typeof commercial.body.checkoutAvailable,'boolean');
 const expected=process.env.QA_EXPECTED_CHECKOUT_AVAILABLE;
 if(expected!==undefined){assert.ok(['true','false'].includes(expected));assert.equal(commercial.body.checkoutAvailable,expected==='true');}
 console.log('PASS: read-only commercial status checked; checkout GET cannot initiate a payment');
 assert.equal(registration.status,200);assert.equal(registration.body.available,true);
 assert.equal(login.status,200);assert.equal(login.body.available,true);
 assert.equal(anonymous.status,401);assert.equal(checkout.status,503);assert.equal(checkout.body.error,'checkout_unavailable');
 for(const [path,marker] of [['/wellbeing/member-hub','member-hub.mjs'],['/wellbeing/private-player','private-player.mjs'],['/sw.js','wellbeing-network'],['/manifest.webmanifest','standalone']]){
  const r=await fetch(origin+path,{headers:{'User-Agent':ua},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
  assert.equal(r.status,200);assert.ok((await r.text()).includes(marker));
 }
 console.log('PASS: production public registration/login readiness, anonymous rejection, checkout GET guard and App assets; no charge or account writes');
}
async function membership(){
 assert.match(free||'',/^[a-f0-9]{64}$/);assert.match(plus||'',/^[a-f0-9]{64}$/);assert.notEqual(free,plus);
 const results=[];
 for(const [token,expected] of [[free,false],[plus,true]]){
  const r=await get('/api/member/entitlement',token);
  assert.equal(r.status,200);assert.equal(r.body.authenticated,true);assert.equal(r.body.plus,expected);assert.ok(r.body.memberId);
  if(process.env.RELEASE_MODE==='activate-temporary-qa'){
   assert.match(r.body.memberId,/^wellbeing-prod-qa-/);
   for(const path of ['/api/member/me','/api/member/preferences','/api/member/payment-history','/api/plus/subscription','/api/plus/entitlement']){
    const denied=await get(path,token);assert.equal(denied.status,401);
   }
  }
  results.push(r.body.memberId);
 }
 assert.notEqual(results[0],results[1]);
 console.log('PASS: authorised distinct FREE and PLUS QA sessions verified; no identity values logged');
}
async function guard(){
 for(const p of finalDrafts){
  for(const path of ['/api/wellbeing/access','/api/wellbeing/catalogue?category='+p.id.slice(0,-3),'/api/wellbeing/session?id='+p.id,'/api/wellbeing/audio?id='+p.id]){
   const r=await get(path);assert.equal(r.status,503);assert.equal(r.body.reason,'wellbeing_not_released');
  }
 }
 console.log('PASS: production Wellbeing release remains inactive');
}
try{
 const phase=process.argv[2];assert.ok(['public-disabled','public-active','preflight','active','rollback'].includes(phase));
 await publicRegression();
 if(phase==='public-disabled'||phase==='rollback')await guard();
 if(phase==='preflight'){await membership();await guard();}
 if(phase==='public-active'){
  const r=await get('/api/wellbeing/access');assert.equal(r.status,401);assert.equal(r.body.reason,'authentication_required');
  console.log('PASS: activated production remains protected after temporary QA cleanup');
 }
 if(phase==='active'){
  await membership();
  const result=await verifyCombined({base:origin,allowedOrigin:origin,plusCookie:'kindelora_session='+plus,freeCookie:'kindelora_session='+free});
  assert.equal(result.sessions.length,6);assert.ok(result.sessions.every(r=>r.exactMasterVerified));
  console.log('PASS: production six exact approved masters, PLUS entitlement, free/anonymous denial and byte ranges');
 }
}catch{console.error('BLOCKED: production regression, session or content verification failed; no private data logged');process.exitCode=1;}
