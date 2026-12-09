import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {countFirstCustomerCandidates} from '../functions/_lib/first-customer-evidence.mjs';
import {onRequestGet} from '../functions/api/member/executive-first-customer.js';
const date='2026-12-09T10:00:00.000Z';
test('real SQLite excludes owner, known QA, expired, disabled, unverified, unpaid and refunded accounts',async()=>{
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE members(id TEXT,disabled_at TEXT,email_verified_at TEXT);
 CREATE TABLE plus_customers(id TEXT,identity_subject TEXT);
 CREATE TABLE plus_subscriptions(id TEXT,customer_id TEXT,brand TEXT,status TEXT,current_period_end TEXT);
 CREATE TABLE plus_payfast_recurring_links(subscription_id TEXT,customer_id TEXT,initial_order_id TEXT);
 CREATE TABLE plus_orders(id TEXT,customer_id TEXT,brand TEXT,status TEXT,currency TEXT,amount_minor INTEGER,payment_reference TEXT);
 CREATE TABLE plus_payment_reconciliations(order_id TEXT,currency TEXT,amount_minor INTEGER,payment_reference TEXT,verification_method TEXT);
 CREATE TABLE plus_payment_events(order_id TEXT,provider TEXT,provider_event_reference TEXT,event_type TEXT);`);
 const add=(id,{disabled=null,verified=date,end='2027-01-09T10:00:00.000Z',status='paid',receipt=true,amount=15000}={})=>{
 db.prepare('INSERT INTO members VALUES(?,?,?)').run(id,disabled,verified);
 db.prepare('INSERT INTO plus_customers VALUES(?,?)').run(id,id);
 db.prepare('INSERT INTO plus_subscriptions VALUES(?,?,?,?,?)').run(id,id,'KIN','active',end);
 db.prepare('INSERT INTO plus_payfast_recurring_links VALUES(?,?,?)').run(id,id,id);
 db.prepare('INSERT INTO plus_orders VALUES(?,?,?,?,?,?,?)').run(id,id,'KIN',status,'ZAR',amount,id);
 if(receipt){db.prepare('INSERT INTO plus_payment_reconciliations VALUES(?,?,?,?,?)').run(id,'ZAR',amount,id,'payfast_itn_and_server_validation');db.prepare('INSERT INTO plus_payment_events VALUES(?,?,?,?)').run(id,'PayFast',id,'COMPLETE');}
 };
 const binding={prepare(sql){return {bind(...args){return {async all(){return {success:true,results:db.prepare(sql).all(...args)}}}}}}};
 assert.equal(await countFirstCustomerCandidates(binding,'owner',date),0);
 add('owner');add('trial-qa-1');add('wellbeing-prod-qa-1');add('expired',{end:'2026-12-01'});add('disabled',{disabled:date});add('unverified',{verified:null});add('unpaid',{receipt:false});add('refunded',{status:'refunded'});add('zero',{amount:0});
 assert.equal(await countFirstCustomerCandidates(binding,'owner',date),0);
 add('customer');assert.equal(await countFirstCustomerCandidates(binding,'owner',date),1);
 db.exec("INSERT INTO plus_payment_events VALUES('customer','PayFast','customer','COMPLETE')");assert.equal(await countFirstCustomerCandidates(binding,'owner',date),1);db.close();
});
test('anonymous and non-owner cannot access customer evidence',async()=>{
 const env={MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'p'.repeat(40),FINANCE_OWNER_MEMBER_ID:'owner',DB:{prepare(sql){assert.match(sql,/member_sessions/);return {bind(){return {first:async()=>({id:'other',email_verified_at:date})}}}}}};
 const url='https://kindelora.pages.dev/api/member/executive-first-customer';
 for(const [request,status] of [[new Request(url),401],[new Request(url,{headers:{cookie:'kindelora_session='+'b'.repeat(64)}}),403]]){const r=await onRequestGet({request,env});assert.equal(r.status,status);assert.equal(r.headers.get('cache-control'),'no-store');}
});
test('Finance shell URL is versioned and loads the first-customer evidence capability',()=>{const html=readFileSync('finance-design-preview.html','utf8'),js=readFileSync('assets/js/finance-operational-shell.js','utf8');assert.match(html,/finance-operational-shell\.js\?v=\d{8}-[a-z0-9-]+/);assert.match(js,/\/api\/member\/executive-first-customer/);assert.match(js,/First paying customer evidence/);});
