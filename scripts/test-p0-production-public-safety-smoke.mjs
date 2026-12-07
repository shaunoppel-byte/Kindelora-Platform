// Public, read-only live smoke. No credentials, payments, account enumeration or writes.
import assert from 'node:assert/strict';
const base='https://kindelora.pages.dev';
async function get(path){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),12000);
 try{
  return await fetch(base+path,{method:'GET',redirect:'manual',cache:'no-store',signal:controller.signal});
 }finally{clearTimeout(timer);}
}
const readiness=await get('/api/member/login-readiness');
assert.equal(readiness.status,200,'production login readiness endpoint must respond');
assert.match(readiness.headers.get('cache-control')||'',/no-store/i);
const result=await readiness.json();
assert.deepEqual(Object.keys(result).sort(),['available','stage']);
assert.equal(typeof result.available,'boolean');
assert.ok(['ready','configuration','schema','crypto'].includes(result.stage));
assert.equal(result.available,result.stage==='ready');
console.log('Production auth preflight: '+result.stage);
if(!result.available)process.exitCode=1;
const session=await get('/api/member/me');
assert.equal(session.status,401,'unauthenticated session must be rejected');
assert.equal(session.headers.get('set-cookie'),null);
console.log('Production unauthenticated session: rejected (401)');
const commercial=await get('/api/plus/status');
assert.equal(commercial.status,200,'public commercial status endpoint');
const commercialBody=await commercial.json();
assert.equal(typeof commercialBody.checkoutAvailable,'boolean');
console.log('Public checkout configuration flag: '+commercialBody.checkoutAvailable+' (not authenticated POST readiness)');
const privateReadiness=await get('/api/member/commercial-readiness');
assert.ok([401,503].includes(privateReadiness.status),'anonymous commercial readiness must deny access');
assert.equal(privateReadiness.headers.get('set-cookie'),null);
const privateBody=await privateReadiness.json();
assert.equal(privateBody.productionPrerequisitesReady,undefined);
assert.equal(privateBody.releaseChecks,undefined);
assert.equal(privateBody.merchantChecks,undefined);
const checkout=await get('/api/plus/checkout');
assert.equal(checkout.status,503,'production checkout GET must stay non-operative independently of POST release state');
assert.match(checkout.headers.get('cache-control')||'',/no-store/i);
const checkoutBody=await checkout.json();
assert.equal(checkoutBody.error,'checkout_unavailable');
assert.equal(checkout.headers.get('set-cookie'),null);
console.log('Production checkout GET: non-operative (503); authenticated POST availability not established');
console.log('PASS: public production preflight and safety guards only; no real member sign-in or PayFast ITN tested');
