import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {executeHostedSandboxTrial,sandboxHostedReady} from '../functions/_lib/plus-trial-hosted-sandbox.mjs';
import {finishExistingSandboxQA} from '../functions/_lib/plus-trial-release-sandbox-qa.mjs';
import {captureTrialSandboxItn} from '../functions/_lib/plus-trial-payfast-sandbox-intake.mjs';
import {sealSandboxToken,openSandboxToken} from '../functions/_lib/plus-trial-sandbox-token-vault.mjs';
import {sandboxSubscriptionRequest,matchSandboxSchedule} from '../functions/_lib/plus-trial-sandbox-provider-api.mjs';
import {canonicalPayfastForm} from '../functions/_lib/payfast-form-signature.mjs';
const now=Date.parse('2026-12-06T10:00:00Z'),ownerId='owner_test_123',secret='ab'.repeat(32),token='01234567-abcd-1234-abcd-0123456789ab',merchant='10000000',pass='fixture-passphrase';
const fx=()=>new Response(JSON.stringify({amount:1,base:'USD',date:'2026-12-04',rates:{ZAR:18}}),{headers:{'content-type':'application/json'}});
function fixture(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 sql.exec('PRAGMA foreign_keys=ON');
 for(const path of ['plus-trial-sandbox-schema.sql','plus-trial-sandbox-provider-evidence.sql','plus-trial-sandbox-hosted-schema.sql'])sql.exec(readFileSync(new URL('./'+path,import.meta.url),'utf8'));
 const db={prepare(text){const q=sql.prepare(text);return {bind(...args){return {async first(){return q.get(...args)??null;},async all(){return {success:true,results:q.all(...args)};},async run(){return {success:true,meta:{changes:Number(q.run(...args).changes)}};}};}};}};
 const env={DB:{},FINANCE_OWNER_MEMBER_ID:ownerId,MEMBER_AUTH_PEPPER:'p'.repeat(40),PAYFAST_TRIAL_SANDBOX_HOSTED_ENABLED:'true',PAYFAST_TRIAL_SANDBOX_RESERVATION_ENABLED:'true',PAYFAST_TRIAL_SANDBOX_ITN_ENABLED:'true',PAYFAST_SANDBOX_ISOLATED_DB_ENABLED:'true',PAYFAST_TRIAL_SANDBOX_DB_IDENTITY_VERIFIED:'true',PAYFAST_SANDBOX_DB:db,PAYFAST_SANDBOX_MERCHANT_ID:merchant,PAYFAST_SANDBOX_MERCHANT_KEY:'fixture-not-real',PAYFAST_SANDBOX_PASSPHRASE:pass,PAYFAST_SANDBOX_ALLOWED_CIDRS:'192.0.2.1/32',PAYFAST_TRIAL_SANDBOX_VAULT_KEY:secret,RESEND_API_KEY:'re_fixture',REGISTRATION_FROM_EMAIL:'test@example.invalid'};
 let message=null,mailCalls=0,mailStatus='delivered',lookupStatus=200;const mailId='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
 const call=(args)=>executeHostedSandboxTrial({env,ownerId,ownerEmail:'owner@example.invalid',nowMs:now,clock:()=>now,fetchImpl:async(url,opt)=>{if(url==='https://api.resend.com/emails'){mailCalls++;message=JSON.parse(opt.body);assert.match(message.html,/SANDBOX TEST ONLY/);assert.match(message.html,/Resume or manage your test/);assert.match(message.text,/Resume your test or check cancellation status/);assert.match(message.html,/ZAR 0\.00/);assert.equal(opt.method,'POST');assert.match(opt.headers['Idempotency-Key'],/^kin-trial-qa\//);return new Response(JSON.stringify({id:mailId}));}if(url==='https://api.resend.com/emails/'+mailId)return new Response(JSON.stringify({id:mailId,subject:message.subject,to:message.to,last_event:mailStatus}),{status:lookupStatus});return fx();},...args});
 const begin=async(plan='monthly')=>{const q=await call({action:'quote',plan});assert.equal(q.ok,true,JSON.stringify(q));const args={quoteRef:q.offer.quoteRef,explicit:true,termsVersion:q.offer.termsVersion};assert.equal((await call({action:'notice',...args})).noticeAccepted,true);assert.equal((await call({action:'verify-notice',...args})).noticeDelivered,true);const r=await call({action:'start',...args});assert.equal(r.ok,true,JSON.stringify(r));return {q,r};};
 const callback=async(reference,billingDate,extra={})=>{
  const body=new URLSearchParams({m_payment_id:reference,pf_payment_id:'12345',payment_status:'COMPLETE',amount_gross:'0.00',merchant_id:merchant,token,billing_date:billingDate,...extra}).toString();
  const raw=body+'&signature='+createHash('md5').update(body+'&passphrase='+pass).digest('hex');
  return captureTrialSandboxItn({db,productionDb:env.DB,env,request:new Request('https://kindelora.pages.dev/api/payfast/trial-sandbox-itn',{headers:{'cf-connecting-ip':'192.0.2.1'}}),raw,fetchImpl:async()=>new Response('VALID'),nowMs:now+1000});
 };
 return {sql,env,call,begin,callback,mailCalls:()=>mailCalls,mailStatus:s=>mailStatus=s,lookupStatus:s=>lookupStatus=s,message:()=>message};
}
const provider=(offer,status='ACTIVE',extra={})=>new Response(JSON.stringify({code:200,status:'success',data:{response:{token,status_text:status,status:1,amount:offer.recurringMinor,frequency:offer.plan==='monthly'?3:6,cycles:0,cycles_complete:0,run_date:offer.billingDate+'T00:00:00+02:00',...extra}}}));
for(const plan of ['monthly','annual'])test(plan+' exact quote, owner consent, real sandbox-only handoff, authenticated ITN and schedule check',async t=>{
 const x=fixture(t),{q,r}=await x.begin(plan),o=q.offer,f=r.redirect.fields;
 assert.equal(r.redirect.action,'https://sandbox.payfast.co.za/eng/process');assert.equal(f.amount,'0.00');assert.equal(f.recurring_amount,(o.recurringMinor/100).toFixed(2));assert.equal(f.frequency,plan==='monthly'?'3':'6');assert.equal(o.recurringMinor,(plan==='monthly'?899:8999)*18);
 assert.equal(f.signature,createHash('md5').update(canonicalPayfastForm(f,pass)).digest('hex'));
 assert.equal((await x.call({action:'start',quoteRef:o.quoteRef,explicit:true,termsVersion:o.termsVersion})).ok,false);
 assert.equal((await x.callback(o.reference,o.billingDate)).ok,true);
 const v=x.sql.prepare('SELECT * FROM kin_sandbox_trial_token_vault').get();
 assert.ok(!JSON.stringify(v).includes(token));assert.equal(await openSandboxToken({sealed:v.sealed_token,reference:o.reference,merchant,secret}),token);
 const d=await x.call({action:'status',reference:o.reference,fetchImpl:async(url,opt)=>{assert.match(url,/\/fetch\?testing=true$/);assert.equal(opt.method,'GET');return provider(o);}});
 assert.equal(d.scheduleVerified,true);assert.equal(d.grantEntitlement,false);
});
test('disabled flag, live merchant, database alias and other owner rejected',async t=>{
 const x=fixture(t);assert.equal(sandboxHostedReady(x.env),true);
 for(const change of [{PAYFAST_TRIAL_SANDBOX_HOSTED_ENABLED:'false'},{PAYFAST_TRIAL_SANDBOX_DB_IDENTITY_VERIFIED:'false'},{PAYFAST_LIVE_MERCHANT_ID:merchant},{DB:x.env.PAYFAST_SANDBOX_DB},{PAYFAST_TRIAL_SANDBOX_VAULT_KEY:''}]){
  assert.equal((await x.call({env:{...x.env,...change},action:'quote',plan:'monthly'})).ok,false);
 }
 assert.equal((await x.call({ownerId:'another_owner',action:'quote',plan:'monthly'})).ok,false);
});
test('expired quote and missing explicit consent cannot issue a handover',async t=>{
 const x=fixture(t),{offer:o}=await x.call({action:'quote',plan:'monthly'});
 for(const extra of [{explicit:false},{termsVersion:'old'},{nowMs:o.expiresAtMs}])assert.equal((await x.call({action:'start',quoteRef:o.quoteRef,explicit:true,termsVersion:o.termsVersion,...extra})).ok,false);
 assert.equal(x.sql.prepare('SELECT count(*) n FROM kin_sandbox_trial_hosted_handoffs').get().n,0);
});
test('cancellation intent is persistent; provider fetch must independently confirm',async t=>{
 const x=fixture(t),{q}=await x.begin(),o=q.offer;
 let d=await x.call({action:'cancel',reference:o.reference});assert.equal(d.cancellationPending,true);assert.equal(d.cancelled,false);
 await x.callback(o.reference,o.billingDate);
 const actions=[];
 const mock=async(url,opt)=>{const a=url.includes('/cancel?')?'cancel':'fetch';actions.push(a);return a==='cancel'?new Response(JSON.stringify({code:200,status:'success',data:{response:true}})):provider(o,actions.length===3?'CANCELLED':'ACTIVE');};
 d=await x.call({action:'cancel',reference:o.reference,fetchImpl:mock});assert.deepEqual(actions,['fetch','cancel','fetch']);assert.equal(d.cancelled,true);assert.equal(d.cancellationPending,false);
 assert.equal(x.sql.prepare('SELECT confirmed_ms FROM kin_sandbox_trial_cancel_requests').get().confirmed_ms,now);
});
test('provider ambiguity is not cancellation; wrong next date or amount fails schedule check',async t=>{
 const x=fixture(t),{q}=await x.begin(),o=q.offer;await x.callback(o.reference,o.billingDate);
 let d=await x.call({action:'status',reference:o.reference,fetchImpl:async()=>provider(o,'ACTIVE',{amount:1})});assert.equal(d.scheduleVerified,false);
 d=await x.call({action:'cancel',reference:o.reference,fetchImpl:async()=>provider(o)});assert.equal(d.cancelled,false);assert.equal(d.cancellationPending,true);
 assert.equal(x.sql.prepare('SELECT confirmed_ms FROM kin_sandbox_trial_cancel_requests').get().confirmed_ms,null);
});
test('AES-GCM vault rejects other reservation, merchant, key and modified ciphertext',async()=>{
 const reference='trial_reference_123',sealed=await sealSandboxToken({token,reference,merchant,secret});
 assert.equal(sealed.length,129);assert.equal(await openSandboxToken({sealed,reference,merchant,secret}),token);
 for(const extra of [{reference:'trial_reference_456'},{merchant:'10000001'},{secret:'cd'.repeat(32)},{sealed:sealed.slice(0,-1)+(sealed.endsWith('0')?'1':'0')}])await assert.rejects(openSandboxToken({sealed,reference,merchant,secret,...extra}));
});
test('API uses alphabetised signature, testing=true, strict cancellation response and no live or charge action',async()=>{
 const base={token,merchantId:merchant,passphrase:pass,nowMs:now};
 let calls=0;
 const r=await sandboxSubscriptionRequest({...base,action:'cancel',fetchImpl:async(url,opt)=>{
  calls++;assert.equal(url,'https://api.payfast.co.za/subscriptions/'+token+'/cancel?testing=true');assert.equal(opt.method,'PUT');assert.equal(opt.redirect,'manual');
  const h=opt.headers,canonical=['merchant-id','passphrase','timestamp','version'].map(k=>k+'='+encodeURIComponent(k==='passphrase'?pass:h[k])).join('&');
  assert.equal(h.signature,createHash('md5').update(canonical).digest('hex'));return new Response(JSON.stringify({code:200,status:'success',data:{response:true}}));
 }});assert.equal(r.cancellationAcknowledged,true);
 assert.equal((await sandboxSubscriptionRequest({...base,action:'adhoc',fetchImpl:async()=>{calls++;}})).ok,false);assert.equal(calls,1);
});

test('provider acceptance without delivery never permits handover; delivery evidence is persisted and duplicate sends blocked',async t=>{
 const x=fixture(t),{offer:o}=await x.call({action:'quote',plan:'monthly'}),args={quoteRef:o.quoteRef,explicit:true,termsVersion:o.termsVersion};
 assert.equal((await x.call({action:'start',...args})).ok,false);
 assert.equal((await x.call({action:'notice',...args})).noticeAccepted,true);
 assert.equal((await x.call({action:'notice',...args})).noticeAccepted,true);assert.equal(x.mailCalls(),1);
 x.mailStatus('sent');assert.equal((await x.call({action:'verify-notice',...args})).noticeDelivered,false);
 assert.equal((await x.call({action:'start',...args})).ok,false);
 x.mailStatus('delivered');assert.equal((await x.call({action:'verify-notice',...args})).noticeDelivered,true);
 assert.equal((await x.call({action:'start',...args})).ok,true);
 const r=x.sql.prepare('SELECT * FROM kin_sandbox_trial_notices').get();assert.ok(!JSON.stringify(r).includes('owner@example.invalid'));assert.equal(r.delivered_ms,now);
});

test('agreement link resumes only the exact owner offer; expired and reserved references do not issue another handover',async t=>{
 const x=fixture(t),{offer:o}=await x.call({action:'quote',plan:'monthly'}),args={quoteRef:o.quoteRef,explicit:true,termsVersion:o.termsVersion};
 assert.equal((await x.call({action:'resume',reference:o.reference})).stage,'review');
 assert.deepEqual((await x.call({action:'resume',reference:o.reference})).offer,o);
 assert.equal((await x.call({action:'resume',reference:'another_test_reference'})).ok,false);
 assert.equal((await x.call({action:'resume',reference:o.reference,ownerId:'another_owner'})).ok,false);
 assert.equal((await x.call({action:'resume',reference:o.reference,nowMs:o.expiresAtMs})).stage,'expired');
 assert.equal((await x.call({action:'notice',...args})).noticeAccepted,true);
 assert.equal((await x.call({action:'resume',reference:o.reference})).stage,'review');
 assert.equal(x.mailCalls(),1);
 assert.equal((await x.call({action:'verify-notice',...args})).noticeDelivered,true);
 assert.equal((await x.call({action:'start',...args})).ok,true);
 const recovered=await x.call({action:'resume',reference:o.reference});
 assert.equal(recovered.stage,'verification');assert.equal(recovered.reference,o.reference);assert.equal(recovered.redirect,undefined);assert.equal(recovered.offer,undefined);
 assert.equal((await x.call({action:'start',...args})).ok,false);
 assert.equal(x.sql.prepare('SELECT count(*) n FROM kin_sandbox_trial_hosted_handoffs').get().n,1);
});

test('actual signed owner email receipt recovers from sending-only provider key without changing the exact trial terms',async t=>{
 const x=fixture(t),{offer:o}=await x.call({action:'quote',plan:'monthly'}),args={quoteRef:o.quoteRef,explicit:true,termsVersion:o.termsVersion};
 assert.equal((await x.call({action:'notice',...args})).noticeAccepted,true);
 const proof=x.message().text.match(/#receipt=([a-f0-9]{64})/)[1];
 assert.equal(x.message().html.includes('#receipt='+proof),true);
 x.lookupStatus(403);
 assert.equal((await x.call({action:'verify-notice',...args})).reason,'notice_lookup_permission_denied');
 assert.equal((await x.call({action:'start',...args})).ok,false);
 for(const extra of [{proof:'0'.repeat(64)},{proof,explicit:false},{proof,ownerId:'another_owner'},{proof,ownerEmail:'different@example.invalid'},{proof,nowMs:o.expiresAtMs}]){
  assert.equal((await x.call({action:'confirm-receipt',...args,...extra})).ok,false);
 }
 const recovered=await x.call({action:'confirm-receipt',...args,proof});
 assert.equal(recovered.noticeDelivered,true);assert.equal(x.mailCalls(),1);
 assert.equal(x.sql.prepare('SELECT delivered_ms FROM kin_sandbox_trial_notices').get().delivered_ms,now);
 assert.equal((await x.call({action:'start',...args})).ok,true);
 assert.equal((await x.call({action:'start',...args})).ok,false);
 assert.equal(x.sql.prepare('SELECT count(*) n FROM kin_sandbox_trial_hosted_handoffs').get().n,1);
});

test('release cleanup is scoped to the existing owner sandbox reference, confirms independently and persists',async t=>{
 const x=fixture(t),reference='kin_trial_ae85dfa8df8b57407aabf35ca01ef'.padEnd(58,'0'),member='trial-qa-release-fixture',quote='fixture-release-quote',owner=createHash('sha256').update('KIN-sandbox-owner-v1:'+ownerId+':'+x.env.MEMBER_AUTH_PEPPER).digest('hex'),bill=Date.parse('2026-12-13T22:00:00Z'),offer={reference,plan:'monthly',recurringMinor:16182,billingDate:'2026-12-14'};
 const sql=x.sql;
 sql.prepare('INSERT INTO kin_sandbox_trial_offers VALUES (?,?,?,?,?,?,?,?,?)').run(quote,reference,member,owner,'monthly',899,16182,now-3000,now+300000);
 sql.prepare('INSERT INTO kin_sandbox_trial_reservations VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run(member,reference,quote,'monthly',16182,'oppel-trial-v1-2026-12-06',now-2000,now-1000,'fixture-mail-ref',now+300000,bill,offer.billingDate);
 sql.prepare('INSERT INTO kin_sandbox_trial_hosted_handoffs VALUES (?,?)').run(reference,now-500);
 assert.equal((await finishExistingSandboxQA({env:x.env,clock:()=>now,fetchImpl:async()=>{throw Error('must not fetch without evidence')}})).ok,false);
 assert.equal((await x.callback(reference,offer.billingDate)).ok,true);
 const calls=[];let cancelled=false;
 const fetchImpl=async(url,opt)=>{
  assert.match(url,/\?testing=true$/);
  const a=url.includes('/cancel?')?'cancel':'fetch';calls.push(a);
  if(a==='cancel'){assert.equal(opt.method,'PUT');cancelled=true;return new Response(JSON.stringify({code:200,status:'success',data:{response:true}}));}
  assert.equal(opt.method,'GET');return provider(offer,cancelled?'CANCELLED':'ACTIVE');
 };
 const result=await finishExistingSandboxQA({env:x.env,clock:()=>now+2000,fetchImpl});
 assert.equal(result.providerCancellationConfirmed,true,JSON.stringify(result));assert.deepEqual(calls,['fetch','fetch','cancel','fetch']);
 assert.equal(sql.prepare('SELECT confirmed_ms FROM kin_sandbox_trial_cancel_requests WHERE trial_reference=?').get(reference).confirmed_ms,now+2000);
 assert.equal((await finishExistingSandboxQA({env:{...x.env,DB:x.env.PAYFAST_SANDBOX_DB},fetchImpl})).ok,false);
 assert.equal((await finishExistingSandboxQA({env:{...x.env,FINANCE_OWNER_MEMBER_ID:'different_owner'},fetchImpl})).ok,false);
});
