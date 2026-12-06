import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {captureTrialSandboxItn,parseTrialSandboxNotification} from '../functions/_lib/plus-trial-payfast-sandbox-intake.mjs';
import {onRequestPost,onRequestGet} from '../functions/api/payfast/trial-sandbox-itn.js';
const now=Date.parse('2026-12-06T10:00:00Z'),bill=Date.parse('2026-12-13T22:00:00Z'),ref='kin_trial_test_123',token='01234567-abcd-1234-abcd-0123456789ab',pass='fixture-passphrase';
function raw(extra={}){
 const fields={m_payment_id:ref,pf_payment_id:'12345',payment_status:'COMPLETE',amount_gross:'0.00',merchant_id:'10000000',token,billing_date:'2026-12-14',...extra};
 const body=new URLSearchParams(fields).toString();
 return body+'&signature='+createHash('md5').update(body+'&passphrase='+pass).digest('hex');
}
function setup(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
 sql.exec('PRAGMA foreign_keys=ON');
 for(const name of ['plus-trial-sandbox-schema.sql','plus-trial-sandbox-provider-evidence.sql'])sql.exec(readFileSync(new URL('./'+name,import.meta.url),'utf8'));
 sql.prepare('INSERT INTO kin_sandbox_trial_reservations VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run('trial-qa-fixture-123',ref,'quote_123','monthly',16182,'oppel-trial-v1-2026-12-06',now,now,'notice_123',now+600000,bill,'2026-12-14');
 const db={prepare(text){const q=sql.prepare(text);return {bind(...args){return {async first(){return q.get(...args)??null;},async run(){return {success:true,meta:{changes:Number(q.run(...args).changes)}};}};}};}};
 const env={PAYFAST_TRIAL_SANDBOX_ITN_ENABLED:'true',PAYFAST_SANDBOX_ISOLATED_DB_ENABLED:'true',PAYFAST_SANDBOX_DB:db,PAYFAST_SANDBOX_MERCHANT_ID:'10000000',PAYFAST_SANDBOX_PASSPHRASE:pass,PAYFAST_SANDBOX_ALLOWED_CIDRS:'192.0.2.1/32'};
 const request=new Request('https://kindelora.pages.dev/api/payfast/trial-sandbox-itn',{headers:{'cf-connecting-ip':'192.0.2.1'}});
 let calls=0;
 const base={db,productionDb:{},env,request,nowMs:now,fetchImpl:async(url,options)=>{calls++;assert.equal(url,'https://sandbox.payfast.co.za/eng/query/validate');assert.equal(options.method,'POST');assert.equal(options.redirect,'manual');return new Response('VALID');}};
 return {sql,base,calls:()=>calls,save:(body=raw(),extra={})=>captureTrialSandboxItn({...base,raw:body,...extra}),rows:()=>sql.prepare('SELECT * FROM kin_sandbox_trial_provider_evidence ORDER BY provider_payment_ref').all()};
}
test('strict zero value and exact minor units; nonzero subcent rejected',()=>{
 assert.equal(parseTrialSandboxNotification(raw()).amountMinor,0);
 assert.equal(parseTrialSandboxNotification(raw({amount_gross:'161.820'})).amountMinor,16182);
 for(const extra of [{amount_gross:'0.001'},{amount_gross:'161.829'},{token:'invalid'},{billing_date:'2026-02-30'},{payment_status:'CANCELLED'}])assert.equal(parseTrialSandboxNotification(raw(extra)),null);
 assert.equal(parseTrialSandboxNotification(raw()+'&token='+token),null);
});
test('authenticated zero setup recorded only as sandbox evidence, token not retained',async t=>{
 const x=setup(t);const r=await x.save();assert.equal(r.ok,true);assert.equal(r.grantEntitlement,false);assert.equal(x.calls(),1);
 const [row]=x.rows();assert.equal(row.amount_minor,0);assert.equal(row.classification,'zero_setup_observed');assert.equal(row.mandate_digest.length,64);assert.ok(!JSON.stringify(row).includes(token));
 assert.equal((await x.save()).ok,true);assert.equal(x.rows().length,1);
});
test('merchant/source/signature/provider rejection cannot write evidence',async t=>{
 const x=setup(t);
 assert.equal((await x.save(raw({merchant_id:'10000001'}))).reason,'merchant_mismatch');
 assert.equal((await x.save(raw(),{request:new Request('https://kindelora.pages.dev',{headers:{'cf-connecting-ip':'192.0.2.2'}})})).reason,'source_rejected');
 assert.equal((await x.save(raw().replace('amount_gross=0.00','amount_gross=1.00'))).reason,'signature_rejected');
 assert.equal(x.calls(),0);
 assert.equal((await x.save(raw(),{fetchImpl:async()=>new Response('INVALID')})).ok,false);
 assert.equal(x.rows().length,0);
});
test('provider outage is retryable, missing or different database blocked',async t=>{
 const x=setup(t);
 assert.equal((await x.save(raw(),{fetchImpl:async()=>{throw Error('offline')}})).status,503);
 assert.equal((await x.save(raw(),{productionDb:x.base.db})).status,503);
 assert.equal((await x.save(raw({m_payment_id:'unknown_trial_123'}))).ok,false);
 assert.equal(x.rows().length,0);
});
test('first receipts and anomalies recorded without claiming paid conversion',async t=>{
 const x=setup(t);
 for(const [id,amount,at,classification,date] of [['1','161.82',now,'early_receipt_observed','2026-12-14'],['2','161.82',bill,'positive_receipt_observed','2026-12-14'],['3','1.00',bill,'amount_mismatch','2026-12-14'],['4','0.00',now,'billing_date_mismatch','2026-12-15']]){
  const r=await x.save(raw({pf_payment_id:id,amount_gross:amount,billing_date:date}),{nowMs:at});assert.equal(r.ok,true);assert.equal(r.commercialAccess,false);
  assert.equal(x.rows().find(r=>r.provider_payment_ref===id).classification,classification);
 }
});
test('conflicting duplicate provider payment is not accepted',async t=>{
 const x=setup(t);await x.save();
 assert.equal((await x.save(raw({amount_gross:'161.82'}),{nowMs:bill})).status,409);
 assert.equal(x.rows().length,1);assert.equal(x.rows()[0].amount_minor,0);
});
test('route disabled by default, oversized requests rejected before processing',async()=>{
 assert.equal((await onRequestPost({request:new Request('https://kindelora.pages.dev',{method:'POST',body:'x'}),env:{}})).status,503);
 const env={PAYFAST_TRIAL_SANDBOX_ITN_ENABLED:'true'};
 assert.equal((await onRequestPost({request:new Request('https://kindelora.pages.dev',{method:'POST',body:'x'.repeat(16385)}),env})).status,413);
 assert.equal((await onRequestGet()).status,405);
});
