// Shared pure structural inspection; no provider authenticity or timezone proof.
import {parsePayfastHistory} from './plus-trial-live-first-receipt.mjs';
const DAY=86400000, OFFSET=7200000, MAX=1024*1024;
const isoDay=n=>new Date(n+OFFSET).toISOString().slice(0,10);
function dateOf(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s))return null;
 const n=Date.parse(s.replace(' ','T')+'+02:00');
 return Number.isSafeInteger(n)&&n>=0&&new Date(n+OFFSET).toISOString().slice(0,19)===s.replace(' ','T')?isoDay(n):null;
}
function validDay(s){return typeof s==='string'&&dateOf(s+' 00:00:00')===s;}
const safe=(reason,extra={})=>({...extra,reason,providerAuthenticated:false,coverageVerified:false,timezoneVerified:false,verified:false,grantEntitlement:false});
export function inspectReportShape(bytes,{declaredDay}={}){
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
  return safe('shape_only',{shapeValid:true,rowCount:rows.length,distinctDayCount:days.size,declaredDayConsistent:declaredDay!==undefined});
 }catch{return safe('report_encoding_invalid',{shapeValid:false});}
}
