// Local operator/automation preflight only. No mail credentials, network,
// provider authentication, release flags, entitlement or database writes.
import {createHash} from 'node:crypto';
import {parsePayfastHistory} from '../functions/_lib/plus-trial-live-first-receipt.mjs';
import {assessTrialReportCandidate} from '../functions/_lib/plus-trial-report-candidate.mjs';
const DAY=86400000, OFFSET=7200000, MAX=1024*1024;
const isoDay=n=>new Date(n+OFFSET).toISOString().slice(0,10);
function dateOf(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s))return null;
 const n=Date.parse(s.replace(' ','T')+'+02:00');
 return Number.isSafeInteger(n)&&n>=0&&new Date(n+OFFSET).toISOString().slice(0,19)===s.replace(' ','T')?isoDay(n):null;
}
function validDay(s){return typeof s==='string'&&dateOf(s+' 00:00:00')===s;}
const safe=(reason,extra={})=>({...extra,reason,providerAuthenticated:false,coverageVerified:false,timezoneVerified:false,verified:false,grantEntitlement:false});
export function inspectReportBytes(bytes,{declaredDay}={}){
 if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>MAX)return safe('report_size_invalid',{shapeValid:false});
 try{
  const csv=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  if(csv.includes('\u0000'))return safe('report_encoding_invalid',{shapeValid:false});
  const rows=parsePayfastHistory(csv);
  if(!rows||rows.length>=1000)return safe('report_shape_invalid',{shapeValid:false});
  const days=new Set();
  for(const row of rows){const d=dateOf(row.Date);if(!d)return safe('report_date_invalid',{shapeValid:false});days.add(d);}
  if(declaredDay!==undefined&&(!validDay(declaredDay)||[...days].some(d=>d!==declaredDay)))return safe('declared_day_mismatch',{shapeValid:false});
  // No raw records, filenames, account references or customer fields returned.
  return safe('shape_only',{shapeValid:true,rowCount:rows.length,distinctDayCount:days.size,declaredDayConsistent:declaredDay!==undefined,sha256:createHash('sha256').update(bytes).digest('hex')});
 }catch{return safe('report_encoding_invalid',{shapeValid:false});}
}
export function assessReportBatch({entries,expected}={}){
 if(!Array.isArray(entries)||entries.length<1||entries.length>16||!expected)return safe('batch_invalid',{candidate:false});
 let total=0;const reports=[],days=new Set();
 for(const entry of entries){
  if(!entry||!validDay(entry.day)||days.has(entry.day))return safe('batch_day_invalid',{candidate:false});
  if(!(entry.bytes instanceof Uint8Array)||(total+=entry.bytes.length)>4*MAX)return safe('batch_capacity',{candidate:false});
  const r=inspectReportBytes(entry.bytes,{declaredDay:entry.day});
  if(!r.shapeValid)return safe(r.reason,{candidate:false});
  days.add(entry.day);
  reports.push({day:entry.day,csv:new TextDecoder('utf-8',{fatal:true}).decode(entry.bytes)});
 }
 const r=assessTrialReportCandidate({...expected,reports});
 // Keep even the candidate payment timestamp out of the generic intake output.
 return safe(r.reason,{candidate:r.candidate===true,reportCount:reports.length});
}
