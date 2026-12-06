// Native local workerd D1 binding (not node:sqlite). No remote bindings,
// Cloudflare credentials, customer data, real provider requests or billing.
// Representative commercial schema plus the exact reviewed trial DDL.
// This is not a remote production D1 or actual provider attestation.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {getPlatformProxy} from 'wrangler';
import {captureLiveTrialEvidence} from '../functions/_lib/plus-trial-live-evidence.mjs';
import {activateVerifiedLiveTrial} from '../functions/_lib/plus-trial-live-activation.mjs';
import {commitVerifiedFirstTrialConversion} from '../functions/_lib/plus-trial-live-conversion.mjs';
import {readVerifiedLiveTrialAccess} from '../functions/_lib/plus-trial-live-access.mjs';
const schema=`CREATE TABLE members(id TEXT PRIMARY KEY,disabled_at TEXT,email_verified_at TEXT,email_normalized TEXT);
 CREATE TABLE plus_customers(id TEXT PRIMARY KEY,identity_subject TEXT NOT NULL UNIQUE);
 CREATE TABLE plus_orders(id TEXT PRIMARY KEY,customer_id TEXT NOT NULL REFERENCES plus_customers(id),brand TEXT NOT NULL,amount_minor INTEGER NOT NULL,currency TEXT NOT NULL,status TEXT NOT NULL,payment_reference TEXT UNIQUE,updated_at TEXT);
 CREATE TABLE plus_order_quotes(order_id TEXT PRIMARY KEY REFERENCES plus_orders(id),plan_id TEXT NOT NULL,display_usd_minor INTEGER NOT NULL,settlement_zar_minor INTEGER NOT NULL,fx_source TEXT NOT NULL,fx_rate_reference TEXT NOT NULL,quoted_at TEXT NOT NULL,expires_at TEXT NOT NULL,accepted_at TEXT NOT NULL);
 CREATE TABLE plus_payment_events(id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES plus_orders(id),provider TEXT NOT NULL,provider_event_reference TEXT NOT NULL UNIQUE,event_type TEXT NOT NULL,verified_at TEXT NOT NULL);
 CREATE TABLE plus_subscriptions(id TEXT PRIMARY KEY,customer_id TEXT NOT NULL REFERENCES plus_customers(id),brand TEXT NOT NULL,status TEXT NOT NULL,current_period_end TEXT NOT NULL,updated_at TEXT,UNIQUE(customer_id,brand));
 CREATE TABLE plus_payfast_recurring_links(initial_order_id TEXT PRIMARY KEY REFERENCES plus_orders(id),subscription_id TEXT NOT NULL UNIQUE REFERENCES plus_subscriptions(id),customer_id TEXT NOT NULL,plan_id TEXT NOT NULL,expected_zar_minor INTEGER NOT NULL,provider_subscription_token TEXT NOT NULL UNIQUE);
 CREATE TABLE plus_payfast_renewal_events(provider_transaction_id TEXT PRIMARY KEY,initial_order_id TEXT,subscription_id TEXT,paid_zar_minor INTEGER,previous_period_end TEXT,new_period_end TEXT);
 CREATE TABLE plus_payfast_renewal_atomic_guard(singleton INTEGER PRIMARY KEY,expected_changes INTEGER NOT NULL);
 CREATE TABLE plus_complimentary_grants(member_id TEXT,brand TEXT,revoked_at TEXT);
 CREATE TABLE plus_payment_reconciliations(order_id TEXT NOT NULL PRIMARY KEY REFERENCES plus_orders(id),payment_reference TEXT NOT NULL UNIQUE,verified_at TEXT NOT NULL,verification_method TEXT NOT NULL,amount_minor INTEGER NOT NULL,currency TEXT NOT NULL);`;

const files=['plus-trial-schema.sql','plus-trial-live-provider-schema.sql','plus-trial-finance-schema.sql','plus-trial-live-cancellation-schema.sql','plus-trial-live-first-receipt-schema.sql','plus-trial-live-conversion-schema.sql','plus-trial-live-checkout-schema.sql'];
const statements=sql=>JSON.parse(execFileSync('python3',['-c',[
'import sys,json,sqlite3',
'buf=""; out=[]',
'for line in sys.stdin:',
' buf+=line',
' if sqlite3.complete_statement(buf):',
'  out.append(buf); buf=""',
'assert not buf.strip() or all(not x.strip() or x.strip().startswith("--") for x in buf.splitlines())',
'print(json.dumps(out))'
].join('\n')],{input:sql,encoding:'utf8'}));
const dir=await mkdtemp(join(tmpdir(),'kin-trial-native-')),config=join(dir,'wrangler.json');
let proxy;
try{
 await writeFile(config,JSON.stringify({name:'kin-trial-local-qa',compatibility_date:'2026-01-01',d1_databases:[{binding:'DB',database_name:'kin-trial-local-only',database_id:'00000000-0000-4000-8000-000000000001',remote:false}]}));
 proxy=await getPlatformProxy({configPath:config,persist:false,remoteBindings:false});
 const db=proxy.env.DB;assert.equal(typeof db.batch,'function');
 const run=(s,...a)=>db.prepare(s).bind(...a).run(),first=(s,...a)=>db.prepare(s).bind(...a).first();
 for(const sql of [schema,...files.map(f=>readFileSync(new URL('./'+f,import.meta.url),'utf8'))]){
  for(const statement of statements(sql)){const r=await run(statement);assert.equal(r.success,true);}
 }
 const now=Date.parse('2026-12-06T10:00:00Z'),bill=Date.parse('2026-12-13T22:00:00Z'),end=now+604800000,received=bill+1000,verified=bill+5000,merchant='12345678',pass='fixture-passphrase',iso=n=>new Date(n).toISOString();
 const env={DB:db,PAYFAST_SANDBOX_DB:{},PAYFAST_TRIAL_LIVE_ITN_ENABLED:'true',PAYFAST_TRIAL_LIVE_DB_IDENTITY_VERIFIED:'true',PAYFAST_LIVE_ITN_ENABLED:'true',PAYFAST_LIVE_MERCHANT_ID:merchant,PAYFAST_SANDBOX_MERCHANT_ID:'10000000',PAYFAST_LIVE_PASSPHRASE:pass,PAYFAST_LIVE_ALLOWED_CIDRS:'192.0.2.1/32',PAYFAST_TRIAL_LIVE_VAULT_KEY:'ab'.repeat(32),PAYFAST_TRIAL_SANDBOX_VAULT_KEY:'cd'.repeat(32),KINDELORA_LIVE_TRIAL_ACCESS_RELEASE_APPROVED:'true',PAYFAST_TRIAL_LIVE_SCHEDULE_VERIFICATION_ENABLED:'true',PAYFAST_TRIAL_LIVE_CONVERSION_ENABLED:'true'};
 for(const [i,plan,amount,race] of [[1,'monthly',15722,false],[2,'annual',157220,false],[3,'monthly',15722,true]]){
  const member='fixture_member_'+i,customer='fixture_customer_'+i,reference='kin_live_trial_native_'+i,quote='fixture_quote_'+i,token='01234567-abcd-1234-abcd-0123456789a'+i,paymentId='1234567'+i;
  await run('INSERT INTO members VALUES (?,NULL,?,?)',member,iso(now-100000),'fixture'+i+'@example.invalid');
  await run('INSERT INTO plus_customers VALUES (?,?)',customer,member);
  await run("INSERT INTO plus_trial_reservations (member_id,reference,quote_ref,plan,currency,recurring_minor,terms_version,accepted_ms,notice_ms,billing_date,earliest_charge_ms) VALUES (?,?,?,?,'ZAR',?,'oppel-trial-v1-2026-12-06',?,?,'2026-12-14',?)",member,reference,quote,plan,amount,now-2000,now-1000,bill);
  await run('INSERT INTO plus_trial_live_order_bindings VALUES (?,?,?,?,?,?,?,?,?,?)',reference,customer,plan,plan==='monthly'?899:8999,amount,'server_verified',quote,iso(now-3000),iso(now+500000),iso(now-2000));
  const raw=(id,value)=>{const body=new URLSearchParams({m_payment_id:reference,pf_payment_id:id,payment_status:'COMPLETE',amount_gross:(value/100).toFixed(2),merchant_id:merchant,token,billing_date:'2026-12-14'}).toString();return body+'&signature='+createHash('md5').update(body+'&passphrase='+pass).digest('hex');};
  const request=new Request('https://kindelora.pages.dev/api/payfast/trial-live-itn',{headers:{'cf-connecting-ip':'192.0.2.1'}});
  const capture=(id,value,at)=>captureLiveTrialEvidence({env,request,raw:raw(id,value),nowMs:at,fetchImpl:async(url,opt)=>{assert.equal(url,'https://www.payfast.co.za/eng/query/validate');assert.equal(opt.method,'POST');return new Response('VALID');}});
  assert.equal((await capture('native_zero_'+i,0,now)).ok,true);
  const a=await activateVerifiedLiveTrial({env,verifiedMemberId:member,reference,clock:()=>now,fetchImpl:async(url,opt)=>{assert.equal(url,'https://api.payfast.co.za/subscriptions/'+token+'/fetch');assert.equal(opt.method,'GET');return new Response(JSON.stringify({code:200,status:'success',data:{response:{token,status:1,status_text:'ACTIVE',amount,frequency:plan==='monthly'?3:6,cycles:0,cycles_complete:0,run_date:'2026-12-14T00:00:00+02:00'}}}));}});
  assert.equal(a.activated,true,JSON.stringify(a));assert.equal((await readVerifiedLiveTrialAccess({db,env,verifiedMemberId:member,nowMs:end-1})).entitled,true);assert.equal((await readVerifiedLiveTrialAccess({db,env,verifiedMemberId:member,nowMs:end})).entitled,false);
  assert.equal((await capture(paymentId,amount,received)).ok,true);
  const e=await first('SELECT mandate_digest FROM plus_trial_live_provider_evidence WHERE provider_payment_ref=?',paymentId);
  // Controlled fixture of independently verified payment time. Existing
  // separate provider-query/history tests exercise the evidence writer.
  await run("INSERT INTO plus_trial_live_verified_first_receipts VALUES (?,?,?,?,?,?,'payfast_live_itn_query_and_history')",reference,paymentId,e.mandate_digest,amount,bill,verified);
  const commit=(override=env)=>commitVerifiedFirstTrialConversion({env:override,reference,clock:()=>verified});
  if(race){
   const wrapped={prepare:s=>db.prepare(s),batch:async ss=>{await run("UPDATE plus_trial_reservations SET status='cancel_pending',cancel_requested_ms=? WHERE reference=?",verified,reference);return db.batch(ss);}};
   assert.equal((await commit({...env,DB:wrapped})).committed,false);
   for(const [table,column,value] of [['plus_orders','id',reference],['plus_order_quotes','order_id',reference],['plus_payment_events','order_id',reference],['plus_subscriptions','customer_id',customer],['plus_payfast_recurring_links','initial_order_id',reference],['plus_payment_reconciliations','order_id',reference],['plus_trial_verified_conversions','trial_reference',reference]]){
    assert.equal((await first('SELECT COUNT(*) n FROM '+table+' WHERE '+column+'=?',value)).n,0,table);
   }
   console.log('PASS native local D1 cancellation race: all seven commercial writes rolled back');
  }else{
   const results=await Promise.all([commit(),commit()]);
   assert.ok(results.some(x=>x.committed===true),JSON.stringify(results));
   assert.equal((await commit()).reason,'already_converted');
   assert.equal((await first('SELECT COUNT(*) n FROM plus_payment_events WHERE order_id=?',reference)).n,1);
   assert.equal((await first('SELECT COUNT(*) n FROM plus_trial_verified_conversions WHERE trial_reference=?',reference)).n,1);
   const p=await first('SELECT current_period_end FROM plus_subscriptions WHERE customer_id=?',customer);
   assert.equal(p.current_period_end,plan==='monthly'?'2027-01-13T22:00:00.000Z':'2027-12-13T22:00:00.000Z');
   assert.equal((await first('SELECT amount_minor FROM plus_payment_reconciliations WHERE order_id=?',reference)).amount_minor,amount);
   console.log('PASS native local D1 '+plan+': atomic activation, exact expiry, first-payment batch and replay');
  }
 }
}finally{try{await proxy?.dispose();}finally{await rm(dir,{recursive:true,force:true});}}
