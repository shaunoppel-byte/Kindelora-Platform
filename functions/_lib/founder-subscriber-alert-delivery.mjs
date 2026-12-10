// Isolated server-only founder alert delivery candidate. No route or scheduler.
// Never call from an unauthenticated request, or inside a payment transaction.
// Reuses the existing Resend transport; no actual send unless separately enabled.
import {formatFounderAlert} from './founder-subscriber-alerts.mjs';
const DAY=86400000,RETRY_WINDOW=12*60*60*1000,LEASE=120000;
const ms=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const validEmail=s=>typeof s==='string'&&s.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s);
const safeSender=s=>typeof s==='string'&&s.length>=3&&s.length<=254&&!/[\r\n]/.test(s);
function config(env){
 const limit=Number(env?.FOUNDER_ALERTS_DAILY_LIMIT);
 if(env?.FOUNDER_ALERTS_ENABLED!=='true'||env.FOUNDER_ALERTS_FREE_QUOTA_VERIFIED!=='true'||env.FOUNDER_ALERT_EMAIL_IDENTITY_VERIFIED!=='true'||env.FOUNDER_ALERT_BRAND!=='KIN'||
 !env.DB||typeof env.DB.prepare!=='function'||!validEmail(env.FOUNDER_ALERT_TO)||
 !safeSender(env.FOUNDER_ALERT_FROM)||typeof env.RESEND_API_KEY!=='string'||
 !env.RESEND_API_KEY.startsWith('re_')||!Number.isInteger(limit)||limit<1||limit>50)return null;
 return {db:env.DB,recipient:env.FOUNDER_ALERT_TO,sender:env.FOUNDER_ALERT_FROM,key:env.RESEND_API_KEY,limit};
}
async function eventHash(key){
 if(typeof key!=='string'||!/^(paid|trial):kin_[A-Za-z0-9_-]{1,128}$/.test(key))throw Error('invalid_event_key');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('KIN-founder-alert-v1:'+key));
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function queueFounderAlerts({env,snapshot,nowMs=Date.now()}={}){
 const c=config(env);if(!c)return {state:'disabled',queued:0};
 if(!ms(nowMs)||!Array.isArray(snapshot?.sources)||snapshot.sources.length!==3||
 new Set(snapshot.sources.map(s=>s.source)).size!==3||snapshot.sources.some(s=>!['initial','conversion','trial'].includes(s.source)||typeof s.available!=='boolean'||!Array.isArray(s.events)||(!s.available&&s.events.length)))throw Error('invalid_alert_snapshot');
 let queued=0;
 for(const source of snapshot.sources){
  for(const event of source.events){
   if(event.source!==source.source||!ms(event.occurredMs)||event.occurredMs>nowMs||!event.eventKey.startsWith(event.type+':'))throw Error('invalid_alert_event');
   const key=await eventHash(event.eventKey),message=formatFounderAlert(event);
   const r=await c.db.prepare("INSERT INTO founder_subscriber_alert_outbox(event_key,event_type,occurred_ms,created_ms,recipient,sender,subject,body,next_attempt_ms) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(event_key) DO NOTHING").bind(key,event.type,event.occurredMs,nowMs,c.recipient,c.sender,message.subject,message.text,nowMs).run();
   if(r.success!==true||![0,1].includes(r.meta?.changes))throw Error('queue_unavailable');
   queued+=r.meta.changes;
  }
 }
 return {state:snapshot.sources.every(s=>s.available)?'queued':'partial_source',queued};
}
// Only a durable claimed row is eligible. No subscriber identifiers are sent.
// Provider idempotency is valid for 24h; retries stop well inside that window.
export async function sendClaimedFounderAlert({env,row,nowMs=Date.now(),fetchImpl=fetch}={}){
 const c=config(env);
 if(!c||!row||row.state!=='sending'||!hex(row.event_key)||row.recipient!==c.recipient||row.sender!==c.sender||
 !ms(nowMs)||!ms(row.first_attempt_ms)||row.first_attempt_ms>nowMs||nowMs-row.first_attempt_ms>=RETRY_WINDOW||
 !ms(row.lease_until_ms)||row.lease_until_ms<=nowMs||!Number.isInteger(row.attempts)||row.attempts<1||row.attempts>3||
 !['KINDELORA — New Paid PLUS Subscriber!','KINDELORA — New 7-Day Trial Subscriber!'].includes(row.subject)||
 typeof row.body!=='string'||!row.body||row.body.length>4000)return {state:'review'};
 try{
  const response=await fetchImpl('https://api.resend.com/emails',{
   method:'POST',signal:AbortSignal.timeout(8000),redirect:'error',
   headers:{Authorization:'Bearer '+c.key,'Content-Type':'application/json','Idempotency-Key':'kin-founder-alert/'+row.event_key},
   body:JSON.stringify({from:row.sender,to:[row.recipient],subject:row.subject,text:row.body})
  });
  if(response.ok){
   const data=await response.json();
   if(typeof data?.id==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(data.id))return {state:'accepted',providerId:data.id};
   return {state:'retry'};
  }
  if(response.status===409){
   try{const data=await response.json();if(data?.name==='concurrent_idempotent_requests')return {state:'retry'};}catch{}
   return {state:'review'};
  }
  return {state:response.status===429||response.status>=500?'retry':'review'};
 }catch{return {state:'retry'};}
}
export async function dispatchFounderAlert({env,clock=()=>Date.now(),fetchImpl=fetch}={}){
 const c=config(env);if(!c)return {state:'disabled'};
 const now=clock();if(!ms(now)||now<RETRY_WINDOW)throw Error('invalid_clock');
 // Never automatically replay a potentially accepted notification after the
 // retry window, or after the configured attempt count is exhausted.
 const expired=await c.db.prepare("UPDATE founder_subscriber_alert_outbox SET state='review',claim_nonce=NULL,lease_until_ms=NULL WHERE state IN ('pending','retry','sending') AND first_attempt_ms IS NOT NULL AND (attempts>=3 OR first_attempt_ms<=?) AND (state<>'sending' OR lease_until_ms<=?)").bind(now-RETRY_WINDOW,now).run();
 if(expired.success!==true)throw Error('queue_unavailable');
 const nonce=crypto.randomUUID(),day=Math.floor(now/DAY)*DAY;
 // Single atomic lease acquisition; recipient/sender changes require review.
 // New-event budget is local and conservative; actual provider free-tier
 // settings and shared registration quota must be verified before activation.
 const row=await c.db.prepare("UPDATE founder_subscriber_alert_outbox SET state='sending',attempts=attempts+1,first_attempt_ms=COALESCE(first_attempt_ms,?),lease_until_ms=?,claim_nonce=? WHERE event_key=(SELECT event_key FROM founder_subscriber_alert_outbox WHERE recipient=? AND sender=? AND attempts<3 AND (first_attempt_ms IS NULL OR first_attempt_ms>?) AND ((state IN ('pending','retry') AND next_attempt_ms<=?) OR (state='sending' AND lease_until_ms<=?)) AND (first_attempt_ms IS NOT NULL OR (SELECT COUNT(*) FROM founder_subscriber_alert_outbox WHERE first_attempt_ms>=? AND first_attempt_ms<?)<?) ORDER BY created_ms,event_key LIMIT 1) RETURNING *").bind(now,now+LEASE,nonce,c.recipient,c.sender,now-RETRY_WINDOW,now,now,day,day+DAY,c.limit).first();
 if(!row)return {state:'no_eligible_event'};
 const result=await sendClaimedFounderAlert({env,row,nowMs:now,fetchImpl});
 const ended=clock();if(!ms(ended)||ended<now)throw Error('invalid_clock');
 let r;
 if(result.state==='accepted'){
  r=await c.db.prepare("UPDATE founder_subscriber_alert_outbox SET state='accepted',provider_message_id=?,accepted_ms=?,claim_nonce=NULL,lease_until_ms=NULL WHERE event_key=? AND state='sending' AND claim_nonce=?").bind(result.providerId,ended,row.event_key,nonce).run();
 }else{
  const retry=result.state==='retry'&&row.attempts<3&&ended-row.first_attempt_ms+300000<RETRY_WINDOW;
  r=await c.db.prepare("UPDATE founder_subscriber_alert_outbox SET state=?,next_attempt_ms=?,claim_nonce=NULL,lease_until_ms=NULL WHERE event_key=? AND state='sending' AND claim_nonce=?").bind(retry?'retry':'review',ended+300000,row.event_key,nonce).run();
  result.state=retry?'retry':'review';
 }
 if(r.success!==true||r.meta?.changes!==1)throw Error('delivery_state_unconfirmed');
 // No private email, payload, provider identifier, or customer data returned.
 return {state:result.state};
}
