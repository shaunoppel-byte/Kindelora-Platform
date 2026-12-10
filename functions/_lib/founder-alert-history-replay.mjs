// GP-24 bounded historical reconciliation; never calls provider or mutates commercial records.
// Run only from authenticated scheduler. Reuses identical acquisition criteria and durable dedupe.
import {collectFounderAlerts} from './founder-subscriber-alerts.mjs';
import {queueFounderAlerts} from './founder-subscriber-alert-delivery.mjs';
const SOURCES=['initial','conversion','trial'],DAY=86400000;
const ms=x=>Number.isSafeInteger(x)&&x>=0&&x<=8640000000000000;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(x);
export async function reconcileFounderAlertHistory({env,clock=()=>Date.now()}={}){
 if(env?.FOUNDER_ALERT_HISTORY_REPLAY_ENABLED!=='true'||env.FOUNDER_ALERT_RUNNER_ENABLED!=='true'||env.FOUNDER_ALERTS_ENABLED!=='true'||env.FOUNDER_ALERT_BRAND!=='KIN'||env.FOUNDER_ALERT_EMAIL_IDENTITY_VERIFIED!=='true'||env.FOUNDER_ALERTS_FREE_QUOTA_VERIFIED!=='true')return {ok:false,state:'disabled',sources:[]};
 const db=env.DB,now=clock(),owner=env.FOUNDER_ALERT_OWNER_MEMBER_ID;
 let exclusions;
 try{exclusions=JSON.parse(env.FOUNDER_ALERT_EXCLUDED_MEMBER_IDS_JSON);}catch{return {ok:false,state:'identity_unverified',sources:[]};}
 if(!db||typeof db.prepare!=='function'||!ms(now)||!id(owner)||!Array.isArray(exclusions)||exclusions.length>500||exclusions.some(x=>!id(x)))return {ok:false,state:'configuration_unverified',sources:[]};
 let rows;
 try{
  const r=await db.prepare("SELECT r.source,r.cutover_ms,r.next_ms,r.horizon_ms,r.generation,r.updated_ms,s.cutover_ms AS normal_cutover_ms,s.next_ms AS normal_next_ms FROM founder_alert_replay_checkpoint r JOIN founder_alert_scan_checkpoint s ON s.source=r.source ORDER BY r.source").all();
  rows=r.results;
  if(r.success!==true||!Array.isArray(rows)||rows.length!==3||new Set(rows.map(x=>x.source)).size!==3||rows.some(x=>!SOURCES.includes(x.source)||![x.cutover_ms,x.next_ms,x.horizon_ms,x.updated_ms,x.normal_next_ms].every(ms)||!Number.isSafeInteger(x.generation)||x.generation<0||x.cutover_ms!==x.normal_cutover_ms||x.next_ms<x.cutover_ms||x.horizon_ms<x.next_ms||x.normal_next_ms<x.horizon_ms||x.updated_ms<x.horizon_ms||x.updated_ms>now||x.normal_next_ms>now))throw Error('checkpoint_integrity');
 }catch{return {ok:false,state:'checkpoint_unavailable',sources:[]};}
 const sources=[];
 for(const cp of rows){
  try{
   if(cp.next_ms===cp.horizon_ms){
    if(cp.normal_next_ms===cp.cutover_ms){sources.push({source:cp.source,state:'idle',queued:0});continue;}
    const r=await db.prepare("UPDATE founder_alert_replay_checkpoint SET next_ms=cutover_ms,horizon_ms=?,generation=generation+1,updated_ms=? WHERE source=? AND generation=? AND next_ms=? AND horizon_ms=? AND updated_ms=?").bind(cp.normal_next_ms,now,cp.source,cp.generation,cp.next_ms,cp.horizon_ms,cp.updated_ms).run();
    if(r.success!==true||r.meta?.changes!==1)throw Error('replay_reset_unconfirmed');
    sources.push({source:cp.source,state:'generation_started',queued:0});continue;
   }
   const untilMs=Math.min(cp.next_ms+DAY,cp.horizon_ms);
   const snapshot=await collectFounderAlerts(db,{sinceMs:cp.next_ms,untilMs,ownerMemberId:owner,excludedMemberIds:exclusions});
   const selected=snapshot.sources.find(x=>x.source===cp.source);
   if(selected?.available!==true){sources.push({source:cp.source,state:'source_unavailable',queued:0});continue;}
   const q=await queueFounderAlerts({env,nowMs:now,snapshot:{sources:SOURCES.map(source=>source===cp.source?selected:{source,available:false,events:[]})}});
   if(!['queued','partial_source'].includes(q.state))throw Error('replay_queue_disabled');
   const r=await db.prepare("UPDATE founder_alert_replay_checkpoint SET next_ms=?,updated_ms=? WHERE source=? AND generation=? AND next_ms=? AND horizon_ms=? AND updated_ms=?").bind(untilMs,now,cp.source,cp.generation,cp.next_ms,cp.horizon_ms,cp.updated_ms).run();
   if(r.success!==true||r.meta?.changes!==1)throw Error('replay_advance_unconfirmed');
   sources.push({source:cp.source,state:untilMs===cp.horizon_ms?'generation_completed':'replaying',queued:q.queued});
  }catch{sources.push({source:cp.source,state:'review_required',queued:0});}
 }
 const ok=sources.every(x=>['idle','generation_started','generation_completed','replaying'].includes(x.state));
 return {ok,state:ok?'replay_cycle_completed':'review_required',sources};
}
