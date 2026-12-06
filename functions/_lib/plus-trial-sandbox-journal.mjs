// Durable sandbox fixture journal. No route, provider calls, production writes,
// customer identities or commercial entitlement. Replay reconstructs state.
import {initialSandboxLifecycle,transitionSandboxLifecycle,sandboxLifecycleSummary} from './plus-trial-sandbox-lifecycle.mjs';
const deny=reason=>({ok:false,reason,authorizesPayment:false,grantEntitlement:false});
const ref=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(s);
const int=n=>Number.isSafeInteger(n)&&n>=0;
const fields=['environment','reference','eventRef','type','atMs','mandateRef','paymentRef','amountMinor','plan','verified'];
function canonical(event){
 if(!event||typeof event!=='object'||Array.isArray(event)||Object.keys(event).some(k=>!fields.includes(k))||event.environment!=='sandbox_fixture'||!ref(event.reference)||!ref(event.eventRef)||!int(event.atMs)||!['mandate','cancel_request','cancel_confirm','first_payment','expire'].includes(event.type))return null;
 const needed={mandate:['mandateRef','amountMinor','plan','verified'],cancel_confirm:['mandateRef','verified'],first_payment:['mandateRef','paymentRef','amountMinor','plan','verified'],cancel_request:[],expire:[]}[event.type];
 const mandatory=fields.slice(0,5).concat(needed);
 if(Object.keys(event).length!==mandatory.length||mandatory.some(k=>!Object.hasOwn(event,k)))return null;
 if(needed.includes('mandateRef')&&!ref(event.mandateRef)||needed.includes('paymentRef')&&!ref(event.paymentRef)||needed.includes('amountMinor')&&!int(event.amountMinor)||needed.includes('plan')&&!['monthly','annual'].includes(event.plan)||needed.includes('verified')&&event.verified!==true)return null;
 return JSON.stringify(Object.fromEntries(mandatory.map(k=>[k,event[k]])));
}
const isolated=({db,productionDb,env})=>env?.PAYFAST_TRIAL_SANDBOX_EVENTS_ENABLED==='true'&&env?.PAYFAST_SANDBOX_ISOLATED_DB_ENABLED==='true'&&!!productionDb&&db!==productionDb&&db===env.PAYFAST_SANDBOX_DB&&typeof db?.prepare==='function';
async function readJournal(db,reference){
 const reservation=await db.prepare("SELECT member_ref,reference,plan,recurring_minor,notice_ms,latest_activation_ms,earliest_charge_ms FROM kin_sandbox_trial_reservations WHERE reference=?").bind(reference).first();
 let state=initialSandboxLifecycle(reservation);
 if(!state.ok)return deny('reservation_unavailable');
 const result=await db.prepare("SELECT event_ref,trial_reference,sequence,event_type,observed_ms,payload_json,mandate_ref,payment_ref FROM kin_sandbox_trial_events WHERE trial_reference=? ORDER BY sequence LIMIT 101").bind(reference).all();
 if(result?.success!==true||!Array.isArray(result.results)||result.results.length>100)return deny('journal_unavailable');
 const rows=result.results;
 for(let i=0;i<rows.length;i++){
  const r=rows[i],e=JSON.parse(r.payload_json);
  if(r.sequence!==i+1||r.trial_reference!==reference||r.event_ref!==e.eventRef||r.event_type!==e.type||!int(r.observed_ms)||r.payload_json!==canonical(e)||r.mandate_ref!==(e.type==='mandate'?e.mandateRef:null)||r.payment_ref!==(e.type==='first_payment'?e.paymentRef:null))return deny('journal_integrity_failure');
  state=transitionSandboxLifecycle(state,e,r.observed_ms);
  if(!state.ok||state.duplicate)return deny('journal_integrity_failure');
 }
 return {ok:true,state,rows};
}
export async function persistSandboxTrialEvent(args={}){
 const {db,event,nowMs}=args;
 if(!isolated(args))return deny('sandbox_disabled');
 const payload=canonical(event);
 if(!payload||!int(nowMs)||event.atMs>nowMs)return deny('invalid_event');
 try{
  const journal=await readJournal(db,event.reference);
  if(!journal.ok)return journal;
  const previous=journal.rows.find(r=>r.event_ref===event.eventRef);
  if(previous)return previous.payload_json===payload?{ok:true,duplicate:true,summary:sandboxLifecycleSummary(journal.state,nowMs),authorizesPayment:false,grantEntitlement:false}:deny('conflicting_replay');
  const next=transitionSandboxLifecycle(journal.state,event,nowMs);
  if(!next.ok)return next;
  const seq=journal.rows.length+1;
  let inserted;
  try{
   inserted=await db.prepare("INSERT INTO kin_sandbox_trial_events(event_ref,trial_reference,sequence,event_type,observed_ms,payload_json,mandate_ref,payment_ref) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM kin_sandbox_trial_events WHERE trial_reference=?)=? ON CONFLICT DO NOTHING").bind(event.eventRef,event.reference,seq,event.type,nowMs,payload,event.type==='mandate'?event.mandateRef:null,event.type==='first_payment'?event.paymentRef:null,event.reference,seq-1).run();
  }catch{/* Ambiguous write: inspect durable state, never blindly resubmit. */}
  const final=await readJournal(db,event.reference);
  if(!final.ok)return final;
  const saved=final.rows.find(r=>r.event_ref===event.eventRef);
  if(!saved)return deny('event_not_committed_retry_or_reconcile');
  if(saved.payload_json!==payload)return deny('conflicting_replay');
  return {ok:true,duplicate:inserted?.success!==true||inserted.meta?.changes!==1,summary:sandboxLifecycleSummary(final.state,nowMs),authorizesPayment:false,grantEntitlement:false};
 }catch{return deny('journal_unavailable');}
}
export async function readSandboxTrialStatus(args={}){
 if(!isolated(args))return deny('sandbox_disabled');
 if(!ref(args.reference)||!int(args.nowMs))return deny('invalid_request');
 try{const r=await readJournal(args.db,args.reference);return r.ok?sandboxLifecycleSummary(r.state,args.nowMs):r;}catch{return deny('journal_unavailable');}
}
