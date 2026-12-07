// Offline, candidate-only reconciliation. No provider authenticity or completeness
// is established by an uploaded report, and no ledger writes or network calls exist.
import {parsePayfastHistory} from './plus-trial-live-first-receipt.mjs';
const DAY=86400000, SAST=7200000;
const int=n=>Number.isSafeInteger(n)&&n>=0;
const date=n=>new Date(n+SAST).toISOString().slice(0,10);
const money=s=>typeof s==='string'&&/^\d{1,9}\.\d{2}$/.test(s)?Number(s.replace('.','')):null;
function timestamp(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s))return null;
 const n=Date.parse(s.replace(' ','T')+'+02:00');
 return int(n)&&new Date(n+SAST).toISOString().slice(0,19)===s.replace(' ','T')?n:null;
}
const result=(reason,candidate=false)=>({candidate,reason,providerAuthenticated:false,coverageVerified:false,verified:false,grantEntitlement:false});
export function assessTrialReportCandidate({reports,reference,paymentRef,amountMinor,setupMs,earliestChargeMs,scheduledMs,observedMs}={}){
 try{
  if(typeof reference!=='string'||typeof paymentRef!=='string'||!/^kin_live_trial_[A-Za-z0-9_-]{1,112}$/.test(reference||'')||!/^\d{1,18}$/.test(paymentRef||'')||!int(amountMinor)||amountMinor<500||amountMinor>99999999999||![setupMs,earliestChargeMs,scheduledMs,observedMs].every(int)||earliestChargeMs-setupMs<7*DAY||scheduledMs<earliestChargeMs||observedMs<scheduledMs||observedMs-scheduledMs>3*DAY||observedMs-setupMs>15*DAY)return result('invalid_candidate_window');
  const days=[];
  for(let n=Math.floor((setupMs+SAST)/DAY)*DAY-SAST;n<=observedMs;n+=DAY)days.push(date(n));
  if(!Array.isArray(reports)||reports.length!==days.length)return result('report_days_missing');
  const byDay=new Map();let totalChars=0;
  for(const entry of reports){
   if(!entry||!days.includes(entry.day)||byDay.has(entry.day))return result('report_days_ambiguous');
   if(typeof entry.csv!=='string'||(totalChars+=entry.csv.length)>4*1024*1024)return result('report_total_capacity');
   const rows=parsePayfastHistory(entry.csv);
   if(!rows||rows.length>=1000)return result('report_shape_or_capacity');
   byDay.set(entry.day,rows);
  }
  let match=null,zeroSetup=null;
  for(const [day,rows] of byDay)for(const row of rows){
   const paid=timestamp(row.Date);
   if(paid===null||date(paid)!==day)return result('report_date_mismatch');
   if(row['PF Payment ID']!==paymentRef&&row['M Payment ID']!==reference)continue;
   if(row['M Payment ID']!==reference)return result('payment_reference_conflict');
   const amount=money(row.Gross);
   // Permit only a distinct, pre-billing zero setup; all other same-reference
   // entries are conflicting, including refunds and unrecognised event types.
   if(row['PF Payment ID']!==paymentRef){
    if(!/^\d{1,18}$/.test(row['PF Payment ID']))return result('invalid_setup_reference');
    if(row.Type==='FUNDS_RECEIVED'&&row.Sign==='CREDIT'&&row.Currency==='ZAR'&&amount===0&&paid>=setupMs&&paid<earliestChargeMs){
     if(zeroSetup!==null)return result('multiple_zero_setup_records');
     zeroSetup=row['PF Payment ID'];continue;
    }
    return result('conflicting_trial_record');
   }
   if(match!==null)return result('duplicate_payment_record');
   if(row.Type!=='FUNDS_RECEIVED'||row.Sign!=='CREDIT'||row.Currency!=='ZAR'||amount!==amountMinor||paid<scheduledMs||paid>observedMs)return result('payment_mismatch');
   match=paid;
  }
  if(match===null)return result('payment_missing');
  return {...result('candidate_match_only',true),candidatePaidMs:match};
 }catch{return result('report_unavailable');}
}
