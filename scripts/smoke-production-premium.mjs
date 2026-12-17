#!/usr/bin/env node
// Read-only production smoke. Do not log secrets or trigger payments.
import {pathToFileURL} from 'node:url';
const base='https://kindelora.pages.dev';
export const checks=[
 {path:'/',status:200,requiredLink:'/discover-plus.html'},
 {path:'/discover-plus.html',status:200,requiredLink:'/plus-checkout.html?plan=monthly',requiredLinks:['/plus-checkout.html?plan=annual']},
 {path:'/experience-centre-preview.html',status:200,requiredLink:'/discover-plus.html',discoveryOnly:true},
 {path:'/plus-checkout.html?plan=monthly',status:200,checkoutDisabled:true},
 {path:'/plus-checkout.html?plan=annual',status:200,checkoutDisabled:true},
 {path:'/motivational-monday.html',status:200,bodyMustInclude:'Checking secure PLUS access for this week',bodyMustNotInclude:['The Difference You May Never See','heygen-speech-2.mp3']},
 {path:'/api/plus/status',status:200,readinessContract:true},
 {path:'/api/member/trial-live-status',status:503,trialStatusGuard:true},
 {path:'/assets/audio/heygen-speech-2.mp3',status:403},
 {path:'/api/plus/weekly',status:403},
 {path:'/plus/archive',status:403},
 {path:'/premium/downloads/reflection.pdf',status:403},
 {path:'/members/favourites',status:403},
 {path:'/assets/plus/private.mp3',status:403},
 {path:'/assets/premium/private.json',status:403},
 {path:'/api/premium/content',status:403},
 {path:'/api/members/profile',status:403},
 {path:'/members/favourites?view=all',status:403},
 {path:'/plus/archive?week=latest',status:403},
 {path:'/api/plus/weekly',status:403,headers:{'Cookie':'kindelora_plus=true; plan=plus; subscription=active'}},
 {path:'/members/favourites',status:403,headers:{'Authorization':'Bearer forged-test-token','X-User-Role':'plus'}},
 {path:'/plus/archive',status:403,headers:{'X-Membership-Status':'active','X-Subscription-Tier':'paid'}},
 {path:'/api/plus/weekly',status:403,headers:{'Cookie':'session=forged; membership=verified','X-PayFast-Status':'COMPLETE'}},
 {path:'/api/plus/weekly?week=latest',status:403,headers:{'Authorization':'Bearer forged-test-token','X-PayFast-Status':'COMPLETE'}},
 {path:'/assets/plus/private.mp3',status:403,headers:{'Range':'bytes=0-1023','Cookie':'kindelora_plus=true'}},
 {path:'/api/plus/weekly',status:403,method:'HEAD'},
 {path:'/api/plus/weekly',status:403,method:'POST',headers:{'Content-Type':'application/json'}},
 {path:'/members/favourites',status:403,method:'OPTIONS'},
 {path:'/plus/archive',status:403,method:'HEAD'}
];
export function checkCheckoutJourney(c,body){
 const errors=[];
 if(c.requiredLink){
  const html=body.replace(/<!--[\s\S]*?-->/g,'');
  const links=[...html.matchAll(/<a\b[^>]*>/gi)].map(([tag])=>tag.match(/\s+href\s*=\s*(["'])(.*?)\1/i)?.[2]);
  for(const link of [c.requiredLink,...(c.requiredLinks||[])])if(!links.includes(link))errors.push('Required live checkout navigation link missing: '+link);
 }
  if(c.discoveryOnly){if(!/\bid=["']plus-checkout-panel["']/i.test(body))errors.push('Legacy membership anchor missing');if(/\bid=["']plus-checkout-button["']/i.test(body))errors.push('Embedded checkout remains in discovery');}
  if(c.checkoutDisabled){
   const button=body.match(/<button\b[^>]*\bid=["']checkout-submit["'][^>]*>/i);
   if(!button)errors.push('PLUS checkout button missing from live checkout page');
   else if(!/\sdisabled(?:\s|>|=)/i.test(button[0]))errors.push('PLUS checkout button enabled in live checkout page HTML');
   const status=body.match(/<span\b[^>]*\bid=["']checkout-status["'][^>]*>([^<]*)<\/span>/i);
   if(!status||!status[0].includes('role="status"')||!status[0].includes('aria-live="polite"')||!['Checking payment availability. No payment has been taken.'].includes(status[1].trim()))errors.push('Live checkout page lacks accessible fail-closed payment readiness status');
   if(button&&!button[0].includes('aria-describedby="checkout-status"'))errors.push('PLUS checkout button missing readiness description');
  }

 return errors;
}

async function run(){
let failures=0;
for(const c of checks){
 try{
  const response=await fetch(base+c.path,{method:c.method||'GET',redirect:c.status===200?'follow':'manual',headers:{'Cache-Control':'no-cache',...(c.headers||{})},signal:AbortSignal.timeout(12000)});
  const body=await response.text();
  if(c.status===200&&new URL(response.url).origin!==new URL(base).origin)throw Error('Public preview redirected off origin');
  const errors=[];
  if(c.trialStatusGuard){if(![401,503].includes(response.status))errors.push('Unauthenticated trial status must be denied');if(/"found"\s*:\s*true|"trialActive"\s*:\s*true|"paidAccess"\s*:\s*true/.test(body))errors.push('Guest trial data leaked');}else if(response.status!==c.status)errors.push('expected HTTP '+c.status+', got '+response.status);
  if(c.bodyMustInclude&&!body.includes(c.bodyMustInclude))errors.push('expected public preview text absent');
  for(const secret of c.bodyMustNotInclude||[])if(body.includes(secret))errors.push('premium content marker leaked');
  errors.push(...checkCheckoutJourney(c,body));
  if(c.readinessContract){
   let data;
   try{data=JSON.parse(body)}catch{errors.push('PLUS readiness response is not JSON')}
   if(data){
    if(typeof data.checkoutAvailable!=='boolean'||data.membershipVerificationAvailable!==false)errors.push('PLUS readiness exposes invalid membership state');
    if(data.paymentProvider!=='PayFast'||data.status!==(data.checkoutAvailable?'commercial_release_configured':'pending_secure_payment_integration'))errors.push('Inconsistent commercial readiness state');
    if(Object.keys(data).sort().join(',')!==['checkoutAvailable','membershipVerificationAvailable','paymentProvider','status'].sort().join(','))errors.push('Readiness exposes unexpected fields');
   }
   if(!response.headers.get('content-type')?.includes('application/json'))errors.push('Readiness missing JSON content type');
   if(!response.headers.get('cache-control')?.includes('no-store'))errors.push('Readiness missing no-store');
   if(response.headers.get('x-content-type-options')!=='nosniff')errors.push('Readiness missing nosniff');
  }
  if(c.status===403&&(!response.headers.get('cache-control')?.includes('no-store')))errors.push('protected response missing no-store');
  if(c.status===403&&body.includes('<!doctype html>'))errors.push('protected route returned HTML');
  if(errors.length)failures++;
  console.log(JSON.stringify({method:c.method||'GET',path:c.path,status:response.status,passed:!errors.length,errors}));
 }catch(error){failures++;console.log(JSON.stringify({method:c.method||'GET',path:c.path,passed:false,error:String(error)}));}
}
console.log(JSON.stringify({target:base,checks:checks.length,failures,passed:failures===0}));
if(failures)process.exitCode=1;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)await run();
