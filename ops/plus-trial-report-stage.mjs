// Staged intake coordinator. Not a public route. No payment or receipt writes.
// Only signed transfer metadata persists; original bytes remain in memory.
import {inspectReportTransportEnvelope} from './plus-trial-report-transport.mjs';
import {createReportNonceConsumer} from './plus-trial-report-nonce.mjs';
import {inspectReportShape} from '../functions/_lib/plus-trial-report-shape.mjs';
const result=(reason,extra={})=>({...extra,reason,providerAuthenticated:false,coverageVerified:false,timezoneVerified:false,verified:false,grantEntitlement:false});
export async function stageSignedReport({db,report,envelope,secret,clock=()=>Date.now()}={}){
 try{
  const nowMs=clock();
  // Snapshot caller-owned bytes before async verification to prevent mutation.
  if(!(report instanceof Uint8Array)||report.length<1||report.length>1048576)return result('invalid_report',{accepted:false});
  const bytes=new Uint8Array(report);
  const transport=await inspectReportTransportEnvelope({envelope,report:bytes,secret,nowMs,consumeNonce:createReportNonceConsumer({db,clock})});
  if(!transport.transportAuthenticated)return result(transport.reason,{accepted:false});
  const shape=inspectReportShape(bytes);
  if(!shape.shapeValid)return result(shape.reason,{accepted:false,transportAuthenticated:true});
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
  // Insert candidate metadata only. New nonce for same exact bytes remains duplicate.
  const r=await db.prepare('INSERT INTO plus_trial_report_intake_candidates (report_sha256,report_bytes,row_count,distinct_day_count,received_ms) VALUES (?,?,?,?,?) ON CONFLICT(report_sha256) DO NOTHING').bind(digest,bytes.length,shape.rowCount,shape.distinctDayCount,nowMs).run();
  if(r?.success!==true||![0,1].includes(r?.meta?.changes))return result('candidate_storage_unavailable',{accepted:false,transportAuthenticated:true});
  // A retry with a fresh signed nonce is possible after a storage interruption.
  return result(r.meta.changes===1?'candidate_recorded':'duplicate_candidate',{accepted:true,duplicate:r.meta.changes===0,transportAuthenticated:true});
 }catch{return result('intake_unavailable',{accepted:false});}
}
