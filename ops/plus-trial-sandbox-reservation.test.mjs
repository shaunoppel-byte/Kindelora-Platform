import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {sandboxTrialOffer,sandboxConsentMatches,reserveSandboxTrial,sandboxTrialFixtureDescriptor} from '../functions/_lib/plus-trial-sandbox-reservation.mjs';
import {canonicalPayfastForm} from '../functions/_lib/payfast-form-signature.mjs';
const DAY=86400000,now=Date.parse('2026-12-06T10:00:00Z');
const memberRef='trial-qa-fixture-123',reference='kin_trial_test_123';
const quote=(plan='monthly')=>({environment:'sandbox',source:'server_verified',plan,usdMinor:plan==='monthly'?899:8999,zarMinor:plan==='monthly'?16182:161982,settlementCurrency:'ZAR',fxReference:'trialfx_test123',issuedAtMs:now,expiresAtMs:now+600000});
function setup(plan='monthly'){
 const q=quote(plan),offer=sandboxTrialOffer({quote:q,memberRef,reference,nowMs:now});
 const consent={...offer,explicit:true,acceptedAtMs:now};
 const notice={environment:'sandbox',verified:true,reference,billingDate:offer.billingDate,recurringMinor:offer.recurringMinor,deliveredAtMs:now,evidenceRef:'notice_fixture_123'};
 return {quote:q,offer,consent,notice};
}
const keys=['member_ref','reference','quote_ref','plan','recurring_minor','terms_version','accepted_ms','notice_ms','notice_ref','latest_activation_ms','earliest_charge_ms','billing_date'];
function database({changes=1,corrupt=false}={}){
 let stored=null,writes=0;
 const db={prepare(sql){return {bind(...v){return {async run(){assert.match(sql,/^INSERT INTO kin_sandbox_trial_reservations/);writes++;stored=Object.fromEntries(keys.map((k,i)=>[k,v[i]]));return {success:true,meta:{changes:writes===1?changes:0}};},async first(){assert.match(sql,/WHERE reference=\? AND member_ref=\?/);assert.deepEqual(v,[reference,memberRef]);return corrupt?{...stored,recurring_minor:1}:stored;}}}}}};
 return {db,get writes(){return writes}};
}
function args(plan='monthly',opts={}){
 const x=setup(plan),fake=database(opts),db=fake.db,productionDb={};
 return {...x,db,productionDb,env:{PAYFAST_TRIAL_SANDBOX_RESERVATION_ENABLED:'true',PAYFAST_SANDBOX_ISOLATED_DB_ENABLED:'true',PAYFAST_SANDBOX_DB:db},memberRef,reference,nowMs:now,fake};
}
for(const plan of ['monthly','annual'])test(plan+' exact full recurring amount and seven-day earliest charge',async()=>{
 const a=args(plan),r=await reserveSandboxTrial(a),o=r.offer;
 assert.equal(r.ok,true);assert.equal(r.stored,true);
 assert.equal(o.billingDate,'2026-12-14');assert.ok(o.earliestChargeMs>=o.latestActivationMs+7*DAY);assert.ok(o.earliestChargeMs<o.latestActivationMs+8*DAY);
 const d=sandboxTrialFixtureDescriptor({reservation:r,nowMs:now});assert.equal(d.ok,true);assert.equal(d.fields.amount,'0.00');assert.equal(d.fields.recurring_amount,(a.quote.zarMinor/100).toFixed(2));assert.equal(d.fields.frequency,plan==='monthly'?'3':'6');assert.equal(d.fields.billing_date,o.billingDate);assert.equal(d.submissionEnabled,false);assert.equal(d.action,undefined);
 assert.equal(d.fields.signature,createHash('md5').update(canonicalPayfastForm(d.fields,'fixture-not-a-passphrase')).digest('hex'));
 assert.equal(sandboxTrialFixtureDescriptor({reservation:r,nowMs:o.latestActivationMs}).ok,false);
});
test('date boundary and expiry are never rounded down',()=>{
 const q={...quote(),issuedAtMs:Date.parse('2026-12-06T21:59:00Z'),expiresAtMs:Date.parse('2026-12-06T22:09:00Z')};
 const o=sandboxTrialOffer({quote:q,memberRef,reference,nowMs:q.issuedAtMs});assert.equal(o.billingDate,'2026-12-15');assert.equal(o.earliestChargeMs,Date.parse('2026-12-14T22:00:00Z'));
});
test('quote is server-owned, unexpired and exact plan',()=>{
 for(const change of [{environment:'live'},{source:'browser'},{usdMinor:1},{expiresAtMs:now},{zarMinor:0}])assert.equal(sandboxTrialOffer({quote:{...quote(),...change},memberRef,reference,nowMs:now}).ok,false);
});
test('consent requires exact terms, member, plan, billing date and amount',async()=>{
 for(const change of [{explicit:false},{recurringMinor:1},{plan:'annual'},{billingDate:'2026-12-13'},{memberRef:'trial-qa-other-123'},{termsVersion:'old'},{acceptedAtMs:now+1}]){
  const a=args();assert.equal((await reserveSandboxTrial({...a,consent:{...a.consent,...change}})).ok,false);assert.equal(a.fake.writes,0);
 }
});
test('missing or mismatched notice blocks every write',async()=>{
 for(const change of [{verified:false},{recurringMinor:1},{billingDate:'2026-12-13'},{deliveredAtMs:now+1},{environment:'live'}]){
 const a=args();assert.equal((await reserveSandboxTrial({...a,notice:{...a.notice,...change}})).ok,false);assert.equal(a.fake.writes,0);
 }
});
test('disabled, live DB, other DB and real identities fail closed',async()=>{
 for(const mode of ['disabled','live','other','real']){
 const a=args();
 if(mode==='disabled')a.env.PAYFAST_TRIAL_SANDBOX_RESERVATION_ENABLED='false';
 if(mode==='live')a.productionDb=a.db;
 if(mode==='other')a.env.PAYFAST_SANDBOX_DB={};
 if(mode==='real')a.memberRef='customer-real-123';
 assert.equal((await reserveSandboxTrial(a)).ok,false);assert.equal(a.fake.writes,0);
 }
});
test('duplicate reservations and mismatched readback cannot produce descriptor',async()=>{
 const a=args();assert.equal((await reserveSandboxTrial(a)).ok,true);assert.equal((await reserveSandboxTrial(a)).ok,false);
 for(const opts of [{changes:0},{corrupt:true}]){
 const b=args('monthly',opts),r=await reserveSandboxTrial(b);assert.equal(r.ok,false);assert.equal(sandboxTrialFixtureDescriptor({reservation:r,nowMs:now}).ok,false);
 }
});
test('schema uses distinct sandbox table and no production writes',async()=>{
 const sql=await readFile(new URL('./plus-trial-sandbox-schema.sql',import.meta.url),'utf8');assert.match(sql,/CREATE TABLE IF NOT EXISTS kin_sandbox_trial_reservations/);assert.doesNotMatch(sql,/CREATE TABLE IF NOT EXISTS plus_trial_reservations/);
});

test('consent and notice remain valid when reservation follows them within quote lifetime',async()=>{const a=args();assert.equal((await reserveSandboxTrial({...a,nowMs:now+1000})).ok,true);});
