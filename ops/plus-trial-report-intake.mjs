// Local operator/automation preflight only. No mail credentials, network,
// provider authentication, release flags, entitlement or database writes.
import {createHash} from 'node:crypto';
import {inspectReportShape} from '../functions/_lib/plus-trial-report-shape.mjs';
import {assessTrialReportCandidate} from '../functions/_lib/plus-trial-report-candidate.mjs';
const MAX=1024*1024;
function validDay(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const n=Date.parse(s+'T00:00:00+02:00');return Number.isSafeInteger(n)&&n>=0&&new Date(n+7200000).toISOString().slice(0,10)===s;}
const safe=(reason,extra={})=>({...extra,reason,providerAuthenticated:false,coverageVerified:false,timezoneVerified:false,verified:false,grantEntitlement:false});
export function inspectReportBytes(bytes,options={}){
 const shape=inspectReportShape(bytes,options);
 return shape.shapeValid?{...shape,sha256:createHash('sha256').update(bytes).digest('hex')}:shape;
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
