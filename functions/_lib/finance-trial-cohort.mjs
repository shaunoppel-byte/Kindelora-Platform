// Pure cohort analytics. Only verified provider-backed facts; no payment writes.
// The conversion observation window is 7 days after the earliest agreed charge.
const DAY=86400000, WINDOW=7*DAY;
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const plans=['monthly','annual'];
const blank=()=>({opted_in:0,started:0,active:0,matured:0,converted:0,matured_converted:0,cancelled:0,pending_setup:0,awaiting_observation:0,active_due_minor:0});
function add(s,r,now){
 s.opted_in++;
 if(r.start_ms===null){s.pending_setup+=r.status==='reserved'?1:0;return;}
 s.started++;
 const cutoff=r.bill_ms+WINDOW;
 const mature=now>=cutoff;
 const converted=r.first_paid_ms!==null;
 const inWindow=converted&&r.first_paid_ms<=cutoff;
 const active=!converted&&r.cancel_ms===null&&r.status==='trialing'&&now<r.end_ms;
 s.active+=Number(active);
 s.matured+=Number(mature);
 s.converted+=Number(converted);
 s.matured_converted+=Number(mature&&inWindow);
 s.cancelled+=Number(r.cancel_ms!==null);
 s.awaiting_observation+=Number(!mature);
 if(active)s.active_due_minor+=r.amount_minor;
}
function finish(s){
 const rate=s.matured?s.matured_converted/s.matured:null;
 return {...s,conversion_percent:rate===null?null:Math.round(rate*10000)/100,projected_active_conversions:rate===null?null:Math.round(s.active*rate*100)/100,projected_active_gross_minor:rate===null?null:Math.round(s.active_due_minor*rate)};
}
export function summarizeTrials(rows,now){
 if(!integer(now)||!Array.isArray(rows)||rows.length>10000)throw Error('invalid_snapshot');
 const seen=new Set(),byPlan=Object.fromEntries(plans.map(p=>[p,blank()])),total=blank(),cohorts=new Map();
 for(const r of rows){
  if(typeof r.reference!=='string'||!r.reference||seen.has(r.reference)||!plans.includes(r.plan)||!integer(r.accepted_ms)||r.accepted_ms>now||!integer(r.amount_minor)||r.amount_minor<500||r.amount_minor>100000000||!integer(r.bill_ms)||r.bill_ms<r.accepted_ms+WINDOW||!['reserved','trialing','cancel_pending','cancelled','expired'].includes(r.status))throw Error('invalid_trial');
  const started=r.start_ms!==null;
  if(started?(!integer(r.start_ms)||r.start_ms<r.accepted_ms||r.start_ms>now||r.end_ms!==r.start_ms+WINDOW||r.bill_ms<r.end_ms):r.end_ms!==null||r.status==='trialing')throw Error('invalid_trial_dates');
  if(r.cancel_ms!==null&&(!integer(r.cancel_ms)||r.cancel_ms<r.accepted_ms||r.cancel_ms>now))throw Error('invalid_cancel');
  if(r.first_paid_ms!==null&&(!started||!integer(r.first_paid_ms)||r.first_paid_ms<r.bill_ms||r.first_paid_ms>now||r.first_paid_minor!==r.amount_minor||r.verified!==1))throw Error('invalid_conversion');
  if(r.first_paid_ms===null&&(r.first_paid_minor!==null||r.verified!==null))throw Error('invalid_conversion_evidence');
  seen.add(r.reference);add(total,r,now);add(byPlan[r.plan],r,now);
  const month=new Date(started?r.start_ms:r.accepted_ms).toISOString().slice(0,7);
  const k=month+':'+r.plan;if(!cohorts.has(k))cohorts.set(k,{month,plan:r.plan,...blank()});add(cohorts.get(k),r,now);
 }
 const per=Object.fromEntries(plans.map(p=>[p,finish(byPlan[p])]));
 const combined=finish(total);
 // Forecast separately by billing interval; never apply pooled rate to a missing plan.
 const forecastable=plans.every(p=>per[p].active===0||per[p].conversion_percent!==null);
 combined.projected_active_conversions=forecastable?Math.round(plans.reduce((a,p)=>a+(per[p].projected_active_conversions??0),0)*100)/100:null;
 combined.projected_active_gross_minor=forecastable?plans.reduce((a,p)=>a+(per[p].projected_active_gross_minor??0),0):null;
 if(total.matured===0){combined.projected_active_conversions=null;combined.projected_active_gross_minor=null;}
 return {total:combined,plans:per,cohorts:[...cohorts.values()].sort((a,b)=>a.month.localeCompare(b.month)||a.plan.localeCompare(b.plan)).map(finish)};
}
