// GP-24 one labelled, explicitly authorized production email test. Never touches customer records.
const OFF=['FOUNDER_ALERT_SCHEDULER_RELEASE_APPROVED','FOUNDER_ALERT_RUNNER_ENABLED','FOUNDER_ALERTS_ENABLED','FOUNDER_ALERT_HISTORY_REPLAY_ENABLED'];
const email=s=>typeof s==='string'&&s.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s);
export async function testFounderAlertEmail({env,clock=()=>Date.now(),fetchImpl=fetch}={}){
 const expires=Date.parse(env?.FOUNDER_ALERT_TEST_EXPIRES_UTC||'');
 const now=clock();
 if(!env||OFF.some(k=>env[k]!==undefined&&env[k]!=='false')||
 env.FOUNDER_ALERT_TEST_APPROVED!=='true'||env.FOUNDER_ALERT_TEST_FREE_QUOTA_VERIFIED!=='true'||
 env.FOUNDER_ALERT_BRAND!=='KIN'||!email(env.FOUNDER_ALERT_TO)||
 env.FOUNDER_ALERT_FROM!==env.REGISTRATION_FROM_EMAIL||
 typeof env.FOUNDER_ALERT_FROM!=='string'||!/^KINDELORA <[^\s<>@]+@oppelenterprises\.co\.za>$/.test(env.FOUNDER_ALERT_FROM)||
 typeof env.RESEND_API_KEY!=='string'||!env.RESEND_API_KEY.startsWith('re_')||
 !Number.isSafeInteger(now)||!Number.isFinite(expires)||expires<=now||expires-now>12*3600000||
 !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(env.FOUNDER_ALERT_TEST_EXPIRES_UTC||''))
 return {state:'test_not_authorized'};
 // Fixed payload and key across retries in the bounded approved window.
 // Provider idempotency is not a permanent once-only guarantee; disable test
 // approval after receipt. Never use the commercial outbox for this synthetic email.
 try{
  const r=await fetchImpl('https://api.resend.com/emails',{
   method:'POST',redirect:'manual',signal:AbortSignal.timeout(8000),
   headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'kin-founder-alert/controlled-test-v1/'+expires},
   body:JSON.stringify({from:env.FOUNDER_ALERT_FROM,to:[env.FOUNDER_ALERT_TO],
    subject:'[TEST ONLY] KINDELORA — Subscriber notification verification',
    text:'This is a controlled KINDELORA founder notification delivery test. No customer registered, subscribed, started a trial or made a payment as a result of this test. Please confirm receipt in the dedicated KINDELORA inbox. Automated subscriber alerts remain disabled.'})
  });
  if(!r.ok||r.status<200||r.status>=300)return {state:'test_not_accepted'};
  const data=await r.json();
  return typeof data?.id==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(data.id)?{state:'provider_accepted'}:{state:'test_unconfirmed'};
 }catch{return {state:'test_unconfirmed'};}
}
