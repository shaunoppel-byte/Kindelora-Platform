// GP-24: isolated server-only checkpointed orchestration candidate.
// Do not expose as a public route or call inside payment/entitlement transactions.
// Deployment requires an authenticated scheduler, verified company identity,
// outbox/checkpoint migrations, explicit operator cutover, and free capacity.
import {collectFounderAlerts} from './founder-subscriber-alerts.mjs';
import {queueFounderAlerts,dispatchFounderAlert} from './founder-subscriber-alert-delivery.mjs';
import {reconcileFounderAlertHistory} from './founder-alert-history-replay.mjs';
const SOURCES=['initial','conversion','trial'];
const HOUR=3600000,DAY=24*HOUR,LAG=60000,OVERLAP=HOUR;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=0&&x<=8640000000000000;
const unavailable=reason=>({ok:false,reason,scans:[],delivery:null});
export async function runFounderAlertCycle({env,clock=()=>Date.now(),fetchImpl=fetch}={}){
 if(env?.FOUNDER_ALERT_RUNNER_ENABLED!=='true'||env.FOUNDER_ALERTS_ENABLED!=='true'||
 env.FOUNDER_ALERT_BRAND!=='KIN'||env.FOUNDER_ALERT_EMAIL_IDENTITY_VERIFIED!=='true'||
 env.FOUNDER_ALERTS_FREE_QUOTA_VERIFIED!=='true'||!env.DB||typeof env.DB.prepare!=='function')
 return unavailable('runner_disabled');
 const owner=env.FOUNDER_ALERT_OWNER_MEMBER_ID;
 let exclusions;
 try{exclusions=JSON.parse(env.FOUNDER_ALERT_EXCLUDED_MEMBER_IDS_JSON);}catch{return unavailable('identity_unverified');}
 if(!id(owner)||!Array.isArray(exclusions)||exclusions.length>500||exclusions.some(x=>!id(x)))return unavailable('identity_unverified');
 const now=clock();if(!ms(now)||now<LAG)return unavailable('clock_unavailable');
 const cutoff=now-LAG,db=env.DB;
 let checkpoints;
 try{
  const result=await db.prepare("SELECT source,cutover_ms,next_ms,updated_ms FROM founder_alert_scan_checkpoint ORDER BY source").all();
  checkpoints=result.results;
  if(result.success!==true||!Array.isArray(checkpoints)||checkpoints.length!==3||new Set(checkpoints.map(r=>r.source)).size!==3||
   checkpoints.some(r=>!SOURCES.includes(r.source)||!ms(r.cutover_ms)||!ms(r.next_ms)||!ms(r.updated_ms)||r.next_ms<r.cutover_ms||r.updated_ms<r.next_ms||r.updated_ms>now||r.next_ms>now))
   return unavailable('checkpoint_unavailable');
 }catch{return unavailable('checkpoint_unavailable');}
 const scans=[];
 for(const cp of checkpoints){
  if(cp.next_ms>=cutoff){scans.push({source:cp.source,state:'caught_up',queued:0});continue;}
  // Bounded one-day advance plus one-hour overlap handles ordinary delayed
  // writes. Long outages remain visible and are caught up in subsequent cycles.
  // A reconciliation arriving later than the overlap needs explicit backfill.
  const sinceMs=Math.max(cp.cutover_ms,cp.next_ms-OVERLAP),untilMs=Math.min(cutoff,cp.next_ms+DAY);
  try{
   const all=await collectFounderAlerts(db,{sinceMs,untilMs,ownerMemberId:owner,excludedMemberIds:exclusions});
   const selected=all.sources.find(s=>s.source===cp.source);
   if(selected?.available!==true){scans.push({source:cp.source,state:'source_unavailable',queued:0});continue;}
   // One source may be unavailable while another succeeds; never advance the
   // unavailable source. Other slots remain unavailable for this scan.
   const snapshot={sources:SOURCES.map(source=>source===cp.source?selected:{source,available:false,events:[]})};
   const queued=await queueFounderAlerts({env,snapshot,nowMs:now});
   if(!['queued','partial_source'].includes(queued.state)){scans.push({source:cp.source,state:'queue_disabled',queued:0});continue;}
   // Every selected event has a durable outbox record before the CAS update.
   // Crash or concurrent scan repeats safely through event-key deduplication.
   const result=await db.prepare("UPDATE founder_alert_scan_checkpoint SET next_ms=?,updated_ms=? WHERE source=? AND cutover_ms=? AND next_ms=? AND updated_ms=?").bind(untilMs,now,cp.source,cp.cutover_ms,cp.next_ms,cp.updated_ms).run();
   if(result.success!==true||result.meta?.changes!==1){scans.push({source:cp.source,state:'checkpoint_unconfirmed',queued:queued.queued});continue;}
   scans.push({source:cp.source,state:untilMs===cutoff?'caught_up':'backlog',queued:queued.queued});
  }catch{scans.push({source:cp.source,state:'scan_unavailable',queued:0});}
 }
 // Separately gated historical sweep, bounded by the normal scan checkpoint.
 let replay={ok:true,state:'disabled',sources:[]};
 if(env.FOUNDER_ALERT_HISTORY_REPLAY_ENABLED==='true'){
  try{replay=await reconcileFounderAlertHistory({env,clock});}catch{replay={ok:false,state:'review_required',sources:[]};}
 }
 // At most one durable delivery lease per cycle. A source outage does not
 // block delivery of already-queued, independently verified acquisition events.
 let delivery;
 try{delivery=(await dispatchFounderAlert({env,clock,fetchImpl})).state;}catch{delivery='delivery_unconfirmed';}
 // A successful HTTP/transport cycle must not hide a dead-letter or a quota-
 // limited queue. Return only counts; the scheduler exposes no customer data.
 let queue;
 try{
  const result=await db.prepare("SELECT state,COUNT(*) AS n FROM founder_subscriber_alert_outbox GROUP BY state").all();
  const states=['pending','sending','retry','accepted','review'];
  if(result.success!==true||!Array.isArray(result.results)||new Set(result.results.map(r=>r.state)).size!==result.results.length||result.results.some(r=>!states.includes(r.state)||!Number.isSafeInteger(r.n)||r.n<0))throw Error('queue_integrity');
  queue=Object.fromEntries(states.map(state=>[state,result.results.find(r=>r.state===state)?.n??0]));
 }catch{return {ok:false,reason:'queue_status_unavailable',scans,delivery};}
 const healthy=replay.ok===true&&scans.every(r=>['caught_up','backlog'].includes(r.state))&&['accepted','no_eligible_event'].includes(delivery)&&queue.review===0;
 return {ok:healthy,reason:healthy?'cycle_completed':'review_required',scans,delivery,queue,replay,backlog:scans.some(s=>s.state==='backlog')||queue.pending+queue.sending+queue.retry>0};
}
