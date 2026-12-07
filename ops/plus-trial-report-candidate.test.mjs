import test from 'node:test';
import assert from 'node:assert/strict';
import {assessTrialReportCandidate as assess} from '../functions/_lib/plus-trial-report-candidate.mjs';
const reference='kin_live_trial_fixture',paymentRef='123456',setupMs=Date.parse('2026-12-07T00:00:00+02:00'),scheduledMs=setupMs+7*86400000,observedMs=scheduledMs+3600000;
const header='Date,Type,Sign,Currency,Gross,M Payment ID,PF Payment ID';
const row=(date='2026-12-14 00:30:00',gross='150.00',ref=reference,id=paymentRef,type='FUNDS_RECEIVED',sign='CREDIT',currency='ZAR')=>[date,type,sign,currency,gross,ref,id].join(',');
const fixture=(extra='')=>({reference,paymentRef,amountMinor:15000,setupMs,earliestChargeMs:scheduledMs,scheduledMs,observedMs,reports:Array.from({length:8},(_,i)=>({day:'2026-12-'+String(i+7).padStart(2,'0'),csv:header+(i===7?'\n'+row()+extra:'')}))});
test('exact match is a candidate only, never verified or entitled',()=>{const r=assess(fixture());assert.equal(r.candidate,true);assert.equal(r.candidatePaidMs,scheduledMs+1800000);for(const k of ['verified','providerAuthenticated','coverageVerified','grantEntitlement'])assert.equal(r[k],false);});
test('missing or duplicated day rejected',()=>{let x=fixture();x.reports.pop();assert.equal(assess(x).candidate,false);x=fixture();x.reports[0]=x.reports[1];assert.equal(assess(x).candidate,false);});
test('duplicates, other positive receipts, refunds and reference conflicts rejected',()=>{for(const r of [row(),row(undefined,'150.00',reference,'999'),row(undefined,'150.00',reference,'999','REFUND','DEBIT'),row(undefined,'150.00','different')])assert.equal(assess(fixture('\n'+r)).candidate,false);});
test('wrong amount, currency, status, early or late receipt rejected',()=>{for(const r of [row(undefined,'149.99'),row(undefined,'150.00',reference,paymentRef,'FUNDS_RECEIVED','CREDIT','USD'),row(undefined,'150.00',reference,paymentRef,'PENDING'),row('2026-12-14 01:01:00'),row('2026-12-13 23:59:59')]){const x=fixture();x.reports[7].csv=header+'\n'+r;assert.equal(assess(x).candidate,false);}});
test('reject shortened trial, invalid calendar timestamps and day mismatches',()=>{let x=fixture();x.setupMs+=1;assert.equal(assess(x).candidate,false);x=fixture();x.reports[0].csv=header+'\n'+row('2026-12-32 00:00:00');assert.equal(assess(x).candidate,false);});
test('prior distinct zero setup does not establish a paid receipt',()=>{const x=fixture();x.reports[0].csv=header+'\n'+row('2026-12-07 00:01:00','0.00',reference,'111');assert.equal(assess(x).candidate,true);x.reports[7].csv=header;assert.equal(assess(x).candidate,false);});
test('malformed report and 1000 row cap fail closed',()=>{let x=fixture();x.reports[0].csv=header+'\n"bad';assert.equal(assess(x).candidate,false);x=fixture();x.reports[0].csv=header+'\n'+Array.from({length:1000},()=>row('2026-12-07 00:00:00','1.00','unrelated','777')).join('\n');assert.equal(assess(x).candidate,false);});
test('multiple or replayed zero setup rows and invalid setup identifiers fail closed',()=>{for(const second of ['111','222']){const x=fixture();x.reports[0].csv=header+'\n'+row('2026-12-07 00:01:00','0.00',reference,'111');x.reports[1].csv=header+'\n'+row('2026-12-08 00:01:00','0.00',reference,second);assert.equal(assess(x).reason,'multiple_zero_setup_records');}const x=fixture();x.reports[0].csv=header+'\n'+row('2026-12-07 00:01:00','0.00',reference,'');assert.equal(assess(x).reason,'invalid_setup_reference');});
test('nonstring provider references and excessive aggregate input fail closed',()=>{const x=fixture();x.paymentRef=123456;assert.equal(assess(x).candidate,false);const y=fixture();for(let i=0;i<5;i++)y.reports[i].csv=header+'\n'+row('2026-12-'+String(i+7).padStart(2,'0')+' 00:01:00','0.00','unrelated','777')+',';const paddedHeader=header+',Extra';for(let i=0;i<5;i++)y.reports[i].csv=paddedHeader+'\n'+row('2026-12-'+String(i+7).padStart(2,'0')+' 00:01:00','1.00','unrelated','777')+','+'x'.repeat(900000);assert.equal(assess(y).reason,'report_total_capacity');});

 // Synthetic fixture based only on the observed dashboard column names and
 // labels. No merchant, customer, payment or card details from the export.
 const dashboardColumns=['Date','Type','Sign','Party','Email / Cell','Name','Description','Currency','Funding Type','Gross','Fee','Net','Balance','M Payment ID','PF Payment ID','Custom_str1','Custom_str2','Custom_str3','Custom_str4','Custom_str5','Custom_int1','Custom_int2','Custom_int3','Custom_int4','Custom_int5'];
 const quotedCSV=rows=>rows.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
 const dashboardRow=(type,sign,ref,id,day='2026-12-14')=>dashboardColumns.map(k=>({'Date':day+' 00:30:00','Type':type,'Sign':sign,'Currency':'ZAR','Funding Type':'Credit Card','Gross':'150.00','M Payment ID':ref,'PF Payment ID':id,'Party':'Synthetic, party','Description':'Synthetic "description"'}[k]??''));
 test('dashboard 25-column quoted LF export parses but topups and outgoing funds never qualify as receipts',async()=>{
  const {parsePayfastHistory}=await import('../functions/_lib/plus-trial-live-first-receipt.mjs');
  const csv=quotedCSV([dashboardColumns,dashboardRow('Funds Sent','Debit',reference,paymentRef),dashboardRow('Topup','Credit',reference,'987654')]);
  const parsed=parsePayfastHistory(csv);
  assert.equal(parsed.length,2);
  assert.deepEqual(parsed.map(r=>[r.Type,r.Sign]),[['Funds Sent','Debit'],['Topup','Credit']]);
  assert.equal(Object.hasOwn(parsed[0],'Email / Cell'),false);
  for(const [type,sign] of [['Topup','Credit'],['Funds Sent','Debit'],['Funds Received','Credit']]){
   const x=fixture();x.reports[7].csv=quotedCSV([dashboardColumns,dashboardRow(type,sign,reference,paymentRef)]);
   const r=assess(x);assert.equal(r.candidate,false);assert.equal(r.verified,false);assert.equal(r.grantEntitlement,false);
  }
 });
 test('unrelated dashboard topup and debit do not masquerade as trial payment',()=>{
  const x=fixture();x.reports[7].csv=quotedCSV([dashboardColumns,dashboardRow('Funds Sent','Debit','unrelated','777'),dashboardRow('Topup','Credit','unrelated','888')]);assert.equal(assess(x).reason,'payment_missing');
 });
