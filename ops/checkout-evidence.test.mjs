import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {checkoutEvidence} from '../functions/_lib/checkout-evidence.mjs';
import {onRequestGet} from '../functions/api/member/executive-checkout-evidence.js';
const asOf='2026-12-09T12:00:00.000Z',accepted='2026-12-09T10:00:00.000Z';
test('real SQLite: exact order cohort, status partition, verified receipts, owner and QA excluded',async()=>{
 const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE members(id TEXT PRIMARY KEY,email_verified_at TEXT);');db.exec(readFileSync('ops/payfast-production-commercial-schema.sql','utf8'));
 const bind={prepare(sql){return {bind(...args){return {async all(){return {success:true,results:db.prepare(sql).all(...args)}}}}}}};
 assert.deepEqual((await checkoutEvidence(bind,'owner',asOf)).counts,{prepared:0,customers:0,pending_open:0,pending_elapsed:0,verified_paid:0,paid_unverified:0,failed_cancelled:0,refunded:0});
 let n=0;
 function add(member,status,{date=accepted,expiry=asOf,receipt=false,source='server_verified',live=true}={}){
 const id=live?'kin_'+(++n).toString(16).padStart(64,'0'):'trial_'+(++n);
 db.prepare('INSERT OR IGNORE INTO members VALUES(?,?)').run(member,accepted);
 db.prepare('INSERT OR IGNORE INTO plus_customers(id,identity_subject) VALUES(?,?)').run(member,member);
 db.prepare('INSERT INTO plus_orders(id,customer_id,brand,amount_minor,currency,status,payment_reference) VALUES(?,?,?,?,?,?,?)').run(id,member,'KIN',15000,'ZAR',status,receipt?id:null);
 db.prepare('INSERT INTO plus_order_quotes VALUES(?,?,?,?,?,?,?,?,?)').run(id,'monthly',899,15000,source,'fx-'+id,date,expiry,date);
 if(receipt){db.prepare('INSERT INTO plus_payment_reconciliations VALUES(?,?,?,?,?,?)').run(id,id,accepted,'payfast_itn_and_server_validation',15000,'ZAR');db.prepare('INSERT INTO plus_payment_events(id,order_id,provider,provider_event_reference,event_type,verified_at) VALUES(?,?,?,?,?,?)').run(id,id,'PayFast',id,'COMPLETE',accepted);}
 }
 add('a','pending',{expiry:'2026-12-09T13:00:00.000Z'});add('a','pending');add('b','paid',{receipt:true});add('c','paid');add('d','failed');add('e','cancelled');add('f','refunded',{receipt:true});
 add('owner','paid',{receipt:true});add('wellbeing-prod-qa-1','paid',{receipt:true});add('trial-qa-1','paid',{receipt:true});add('old','paid',{date:'2026-11-30T10:00:00.000Z'});add('trial','paid',{live:false});add('synthetic','paid',{source:'fixture'});
 assert.deepEqual((await checkoutEvidence(bind,'owner',asOf)).counts,{prepared:7,customers:6,pending_open:1,pending_elapsed:1,verified_paid:1,paid_unverified:1,failed_cancelled:2,refunded:1});db.close();
});
test('anonymous and non-owner denied before accessing orders',async()=>{
 const env={MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'p'.repeat(40),FINANCE_OWNER_MEMBER_ID:'owner',DB:{prepare(sql){assert.match(sql,/member_sessions/);return {bind(){return {first:async()=>({id:'other',email_verified_at:asOf})}}}}}};
 const url='https://kindelora.pages.dev/api/member/executive-checkout-evidence';
 for(const [request,status] of [[new Request(url),401],[new Request(url,{headers:{cookie:'kindelora_session='+'b'.repeat(64)}}),403]]){const r=await onRequestGet({request,env});assert.equal(r.status,status);assert.equal(r.headers.get('cache-control'),'no-store');}
});
test('malformed or incomplete order partitions cannot become misleading totals',async()=>{
 const bind={prepare(){return {bind(){return {all:async()=>({success:true,results:[{prepared:1,customers:1,pending_open:0,pending_elapsed:0,verified_paid:0,paid_unverified:0,failed_cancelled:0,refunded:0}]})}}}}};
 await assert.rejects(checkoutEvidence(bind,'owner',asOf));
});
