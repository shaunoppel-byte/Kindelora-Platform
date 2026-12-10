// Scheduled notification runner; never print tokens, payloads, recipient or customer data.
import {verifyFounderAlertScheduler} from '../functions/_lib/founder-alert-scheduler-auth.mjs';
async function main(){
 const endpoint='https://kindelora.pages.dev/api/internal/founder-alert-scheduler';
 const action=process.env.FOUNDER_ALERT_TEST_REQUESTED==='true'?'test_email':process.env.FOUNDER_ALERT_RUN_APPROVED==='true'?'cycle':'probe';
 const url=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
 if(url.protocol!=='https:'||!url.hostname.endsWith('.actions.githubusercontent.com'))throw Error('OIDC unavailable');
 url.searchParams.set('audience','kin-founder-alert-scheduler-v1');
 const t=await fetch(url,{headers:{Authorization:'Bearer '+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!t.ok)throw Error('OIDC unavailable');
 const {value}=await t.json();
 if(typeof value!=='string'||!await verifyFounderAlertScheduler('Bearer '+value,action==='test_email'?{requiredEvent:'workflow_dispatch'}:undefined))throw Error('OIDC verification failed');
 const r=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+value,'Content-Type':'application/json'},body:JSON.stringify({action}),redirect:'error',signal:AbortSignal.timeout(90000)});
 if(!r.ok||r.headers.get('x-kin-alert-revision')!=='gp24-scheduler-v1')throw Error('scheduler HTTP or revision failure');
 const data=await r.json();
 if(data.ok!==true|| (action==='probe'?data.authenticated!==true:action==='test_email'?data.testAccepted!==true:data.cycleCompleted!==true))throw Error('scheduler result unconfirmed');
 console.log(action==='probe'?'PASS signed scheduler probe; enabled='+String(data.enabled===true):action==='test_email'?'PASS labelled email accepted by provider; confirm actual inbox receipt':'PASS notification cycle; backlog='+String(data.backlog===true));
}
try{await main();}catch{console.error('BLOCKED: founder alert scheduler not verified');process.exitCode=1;}
