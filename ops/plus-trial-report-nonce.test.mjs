import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createReportNonceConsumer as consumer} from './plus-trial-report-nonce.mjs';
import {makeReportTransportEnvelope,inspectReportTransportEnvelope} from './plus-trial-report-transport.mjs';
const schema=readFileSync(new URL('./plus-trial-report-nonce-schema.sql',import.meta.url),'utf8');
const now=1796688000000,nonce='ab'.repeat(16);
function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec(schema);sql.exec(schema);
 const db={prepare:q=>({bind:(...args)=>({run:async()=>({success:true,meta:{changes:Number(sql.prepare(q).run(...args).changes)}})})})};
 return {sql,db,consume:consumer({db,clock:()=>now})};
}
test('real SQLite unique constraint allows exactly one concurrent nonce consumption',async()=>{const {sql,db,consume}=fixture();try{const other=consumer({db,clock:()=>now});assert.equal((await Promise.all([consume(nonce,now),other(nonce,now),consume(nonce,now)])).filter(Boolean).length,1);assert.equal(sql.prepare('SELECT count(*) n FROM plus_trial_report_transport_nonces').get().n,1);assert.throws(()=>sql.exec('UPDATE plus_trial_report_transport_nonces SET issued_ms=0'));}finally{sql.close();}});
test('reject malformed, stale, future and missing DB with zero writes',async()=>{const {sql,consume}=fixture();try{for(const [n,t] of [['bad',now],[nonce,now-300001],[nonce,now+1],[nonce,NaN]])assert.equal(await consume(n,t),false);assert.equal(sql.prepare('SELECT count(*) n FROM plus_trial_report_transport_nonces').get().n,0);assert.equal(await consumer({clock:()=>now})(nonce,now),false);}finally{sql.close();}});
test('SQL independently enforces nonce format and freshness',()=>{const {sql}=fixture();try{const q=sql.prepare('INSERT INTO plus_trial_report_transport_nonces VALUES (?,?,?)');for(const args of [['x'.repeat(32),now,now],[nonce,now,now-1],[nonce,now,now+300001]])assert.throws(()=>q.run(...args));}finally{sql.close();}});
test('signed transport plus durable journal rejects replay without authorising payment',async()=>{const {sql,consume}=fixture();try{const report=new TextEncoder().encode('synthetic report'),secret=new Uint8Array(32).fill(42),envelope=await makeReportTransportEnvelope({report,secret,issuedMs:now,nonce});const x={report,secret,envelope,nowMs:now,consumeNonce:consume};const bad={...x,envelope:{...envelope,signature:'0'.repeat(64)}};assert.equal((await inspectReportTransportEnvelope(bad)).transportAuthenticated,false);assert.equal(sql.prepare('SELECT count(*) n FROM plus_trial_report_transport_nonces').get().n,0);const r=await inspectReportTransportEnvelope(x);assert.equal(r.transportAuthenticated,true);for(const k of ['verified','providerAuthenticated','coverageVerified','grantEntitlement'])assert.equal(r[k],false);assert.equal((await inspectReportTransportEnvelope(x)).reason,'nonce_unavailable_or_replayed');}finally{sql.close();}});
