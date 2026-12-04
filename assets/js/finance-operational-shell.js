(()=>{'use strict';const by=id=>document.getElementById(id);document.querySelectorAll('[data-tab]').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('[data-tab]').forEach(b=>b.removeAttribute('aria-current'));btn.setAttribute('aria-current','page');document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('active',p.id===btn.dataset.tab));by('page-title').textContent=btn.textContent.trim().slice(2);document.querySelector('header.top').dataset.financeScene=['analytics','reporting'].includes(btn.dataset.tab)?'skyline':'globe';}));for(const id of ['overview-rows','invoice-rows','analytics-table','report-rows']){const body=by(id);const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=body.closest('table').querySelectorAll('thead th').length;td.className='empty';td.textContent='Verified source not connected — records unavailable';tr.append(td);body.replaceChildren(tr);}for(const id of ['analytics-bars','analytics-legend','analytics-trend','analytics-checks'])by(id).textContent='Verified source not connected';for(const id of ['report-preview','report-pdf','report-print','report-export','finance-ask','finance-copy-answer','copy-review','analytics-refresh']){const b=by(id);if(b){b.disabled=true;b.title='Requires verified source connection';}}document.querySelectorAll('[data-ask]').forEach(b=>b.disabled=true);})();
(()=>{'use strict';const by=id=>document.getElementById(id),cards=[...document.querySelectorAll('[data-traffic-company]')],dialog=by('finance-detail');let generation=0;const filter=()=>{const scope=by('business').value;for(const card of cards)card.hidden=scope!=='all'&&card.dataset.trafficCompany!==scope;};by('business').addEventListener('change',filter);filter();for(const card of cards)card.addEventListener('click',async()=>{const ticket=++generation,period=by('traffic-period').value,company=card.dataset.trafficCompany.toLowerCase(),context=by('finance-detail-context'),head=by('finance-detail-head'),body=by('finance-detail-body'),total=by('finance-detail-total');by('finance-detail-title').textContent=card.dataset.trafficName+' · website visits';context.textContent=period+' · UTC';head.replaceChildren();body.replaceChildren();total.textContent='Checking verified source…';dialog.showModal();dialog.addEventListener('close',()=>card.focus(),{once:true});by('finance-detail-x').focus();try{if(!['kin','kindelora','smv'].includes(company)||!['today','week','month','launch'].includes(period))throw Error('Unavailable');const res=await fetch('/api/member/executive-traffic?'+new URLSearchParams({period,brand:company==='smv'?'SMV':'KIN'}),{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}}),d=await res.json();const valid=n=>Number.isSafeInteger(n)&&n>=0;if(!res.ok||d.ok!==true||d.source!=='cloudflare_web_analytics'||d.brand!==(company==='smv'?'SMV':'KIN')||d.period!==period||!valid(d.visits)||!valid(d.pageviews)||!Number.isFinite(Date.parse(d.asOf))||!Array.isArray(d.daily)||!d.daily.every(r=>/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&valid(r.visits)&&valid(r.pageviews))||d.daily.reduce((s,r)=>s+r.visits,0)!==d.visits||d.daily.reduce((s,r)=>s+r.pageviews,0)!==d.pageviews)throw Error('Unavailable');if(ticket!==generation||!dialog.open)return;const row=(tag,values)=>{const tr=document.createElement('tr');for(const value of values){const cell=document.createElement(tag);cell.textContent=String(value);tr.append(cell);}return tr;};head.append(row('th',['Date (UTC)','Visits','Page views']));for(const r of d.daily)body.append(row('td',[r.date,r.visits,r.pageviews]));context.textContent=period+' · UTC · Cloudflare Web Analytics · Refreshed '+d.asOf;total.textContent=d.visits.toLocaleString()+' visits · '+d.pageviews.toLocaleString()+' page views';}catch{if(ticket!==generation||!dialog.open)return;context.textContent=period+' · UTC · Last attempted '+new Date().toISOString();total.textContent='Unavailable — no verified measurements';}});dialog.addEventListener('close',()=>{generation++;});for(const id of ['finance-detail-x','finance-detail-close'])by(id).addEventListener('click',()=>dialog.close());})();

/* Owner-authorized read-only receipts; independent of visitor analytics. */
(()=>{'use strict';
 const body=document.getElementById('overview-rows');
 if(!body)return;
 const table=body.closest('table');
 if(!table)return;
 const section=document.createElement('section');
 section.setAttribute('aria-label','Verified KINDELORA receipts');
 const heading=document.createElement('h3');heading.textContent='KINDELORA · Verified gross receipts';
 const status=document.createElement('p');status.setAttribute('role','status');
 const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Refresh verified receipts';
 const detail=document.createElement('button');detail.type='button';detail.className='metric';detail.style.textDecoration='underline';detail.textContent='—';detail.disabled=true;const count=document.createElement('button');count.type='button';count.className='metric';count.style.textDecoration='underline';count.disabled=true;count.textContent='—';count.setAttribute('aria-label','Verified payment count — view transactions');detail.setAttribute('aria-label','Verified gross receipts — view transactions');section.append(heading,detail,document.createTextNode(' · Verified payments: '),count,status,refresh);table.before(section);
 const money=n=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(n/100);
 const valid=n=>Number.isSafeInteger(n)&&n>=0;
 let snapshot=null;
 function openReceipts(trigger){const d=snapshot,dialog=document.getElementById('finance-detail');if(!d||!dialog||dialog.open)return;const r=d.receipts;
 const row=(tag,values)=>{const tr=document.createElement('tr');for(const value of values){const cell=document.createElement(tag);cell.textContent=String(value);tr.append(cell);}return tr;};
 document.getElementById('finance-detail-title').textContent='KINDELORA · Verified gross receipts';
 document.getElementById('finance-detail-context').textContent=r.from+' to '+r.to+' (exclusive) · ZAR · UTC · Refreshed '+d.asOf;
 document.getElementById('finance-detail-total').textContent=money(r.gross_minor)+' · '+r.receipt_count+' receipts';
 document.getElementById('finance-detail-head').replaceChildren(row('th',['Reference','Verified (UTC)','Plan','Type','Gross ZAR']));
 document.getElementById('finance-detail-body').replaceChildren(...r.transactions.map(t=>row('td',[t.reference,t.verified_at,t.plan,t.kind,money(t.amount_minor)])));
 dialog.addEventListener('close',()=>trigger.focus(),{once:true});dialog.showModal();document.getElementById('finance-detail-x').focus();
 }
 detail.addEventListener('click',()=>openReceipts(detail));count.addEventListener('click',()=>openReceipts(count));
 async function load(){
 snapshot=null;detail.disabled=count.disabled=true;detail.textContent=count.textContent='—';refresh.disabled=true;status.textContent='Checking verified receipts…';
 const now=new Date(),from=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString().slice(0,10),to=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()+1)).toISOString().slice(0,10);
 try{
 const response=await fetch('/api/member/executive-receipts?'+new URLSearchParams({from,to}),{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});
 if(!response.ok)throw new Error('Unavailable');
 const data=await response.json(),r=data.receipts;
 if(data.ok!==true||data.source!=='verified_payfast_receipts'||!r||r.brand!=='KIN'||r.currency!=='ZAR'||r.from!==from||r.to!==to||!valid(r.gross_minor)||!valid(r.receipt_count)||typeof data.asOf!=='string'||!Number.isFinite(Date.parse(data.asOf)))throw new Error('Invalid source');
 if(Array.isArray(r.transactions)&&r.transactions.length===r.receipt_count&&new Set(r.transactions.map(t=>t.reference)).size===r.receipt_count&&r.transactions.every(t=>typeof t.reference==='string'&&t.reference&&valid(t.amount_minor)&&t.amount_minor>0&&Number.isFinite(Date.parse(t.verified_at))&&['monthly','annual'].includes(t.plan)&&['initial','renewal'].includes(t.kind))&&r.transactions.reduce((sum,t)=>sum+t.amount_minor,0)===r.gross_minor){snapshot=data;detail.disabled=count.disabled=false;detail.textContent=money(r.gross_minor);count.textContent=r.receipt_count.toLocaleString();}
 status.textContent=money(r.gross_minor)+' · '+r.receipt_count+' verified receipts · Month to date (UTC) · Refreshed '+new Date(data.asOf).toISOString()+' · Fees and bank settlement unavailable';
 }catch{status.textContent='Verified receipts unavailable — source or owner session not available. Last attempted '+new Date().toISOString();}
 finally{refresh.disabled=false;}
 }
 const scope=document.getElementById('business');function filter(){section.hidden=!!scope&&!['all','kin','kindelora'].includes(scope.value.toLowerCase());}if(scope)scope.addEventListener('change',filter);filter();refresh.addEventListener('click',load);load();
})();

(()=>{'use strict';
 const panel=document.getElementById('overview');if(!panel)return;
 const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;};
 const section=el('section',''),heading=el('h2','','KINDELORA · Customer performance'),status=el('p','muted'),refresh=el('button','action','Refresh registrations'),grid=el('div','stats');
 section.setAttribute('aria-label','KINDELORA customer performance');status.setAttribute('role','status');refresh.type='button';
 const values={};let registrationSnapshot=null;
 for(const [key,label,note] of [['total','Total registrations','Includes owner account'],['non_owner_enabled','External enabled accounts','Excludes owner; may include tests'],['non_owner_verified','External verified accounts','Email verified; may include tests'],['free','Verified accounts without PLUS','External enabled and verified; no paid-through access'],['paid','PLUS paid-through accounts','External enabled and verified; includes cancelled until expiry']]){
 const card=el('div','card'),value=el(['total','non_owner_enabled','non_owner_verified','free','paid'].includes(key)?'button':'div','metric','—');if(value.tagName==='BUTTON'){value.type='button';value.disabled=true;value.style.textDecoration='underline';value.addEventListener('click',()=>openRegistration(key,label,value));}values[key]=value;if(key==='visitors'){value.id='kin-live-visits';value.setAttribute('role','status');}card.append(el('div','muted',label),value,el('div','muted',note));grid.append(card);}
 const controls=el('div','controls');controls.append(refresh);section.append(heading,grid,status,controls);panel.prepend(section);
 const scope=document.getElementById('business');const filter=()=>{if(scope)section.hidden=scope.value!=='all'&&scope.value!=='KIN'&&scope.value.toLowerCase()!=='kindelora';};if(scope){scope.addEventListener('change',filter);filter();}
 function openRegistration(key,label,trigger){const d=registrationSnapshot,dialog=document.getElementById('finance-detail');if(!d||!dialog||dialog.open)return;const rows=d.accounts.filter(r=>key==='total'||(!r.owner&&r.enabled&&(key==='non_owner_enabled'||(r.verified&&(key==='non_owner_verified'||(key==='paid'&&r.paid_through)||(key==='free'&&!r.paid_through))))));const row=(tag,items)=>{const tr=el('tr');for(const item of items)tr.append(el(tag,'',String(item)));return tr;};document.getElementById('finance-detail-title').textContent='KINDELORA · '+label;document.getElementById('finance-detail-context').textContent='All-time account snapshot · '+d.asOf+' · Anonymous record numbers; may include tests';document.getElementById('finance-detail-total').textContent=String(rows.length)+' accounts';document.getElementById('finance-detail-head').replaceChildren(row('th',['Snapshot record','Account type','Enabled','Email verified','PLUS paid-through']));document.getElementById('finance-detail-body').replaceChildren(...rows.map(r=>row('td',[r.record,r.owner?'Owner':'External',r.enabled?'Yes':'No',r.verified?'Yes':'No',r.paid_through?'Yes':'No'])));dialog.addEventListener('close',()=>trigger.focus(),{once:true});dialog.showModal();document.getElementById('finance-detail-x').focus();}
 let busy=false;
 async function load(){if(busy||section.hidden)return;busy=true;refresh.disabled=true;status.textContent='Checking registration source…';
 try{const res=await fetch('/api/member/executive-member-count',{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});if(!res.ok)throw Error('Unavailable');const d=await res.json(),c=d.counts;if(d.ok!==true||d.source!=='members'||!c||![c.total,c.non_owner_enabled,c.non_owner_verified].every(n=>Number.isSafeInteger(n)&&n>=0)||c.non_owner_verified>c.non_owner_enabled||c.non_owner_enabled>c.total||!Number.isFinite(Date.parse(d.asOf)))throw Error('Invalid source');
 const a=d.accounts;registrationSnapshot=Array.isArray(a)&&a.length===c.total&&a.every(r=>Number.isSafeInteger(r.record)&&['owner','enabled','verified','paid_through'].every(k=>typeof r[k]==='boolean'))&&new Set(a.map(r=>r.record)).size===a.length&&a.filter(r=>!r.owner&&r.enabled).length===c.non_owner_enabled&&a.filter(r=>!r.owner&&r.enabled&&r.verified).length===c.non_owner_verified?d:null;for(const key of ['total','non_owner_enabled','non_owner_verified']){values[key].textContent=String(c[key]);values[key].disabled=!registrationSnapshot;}for(const key of ['free','paid']){values[key].disabled=!registrationSnapshot;values[key].textContent=registrationSnapshot?String(a.filter(r=>!r.owner&&r.enabled&&r.verified&&r.paid_through===(key==='paid')).length):'—';}status.textContent='Live registration source connected · Updated '+new Date(d.asOf).toLocaleString();}
 catch{registrationSnapshot=null;for(const key of ['total','non_owner_enabled','non_owner_verified','free','paid']){values[key].textContent='—';values[key].disabled=true;}status.textContent='Registration counts unavailable — owner session or source not available. Last attempted '+new Date().toISOString();}finally{busy=false;refresh.disabled=false;}}
 refresh.addEventListener('click',load);if(scope)scope.addEventListener('change',load);load();setInterval(()=>{if(!document.hidden)load();},60000);
})();

(()=>{'use strict';
const panel=document.querySelector('[aria-label="KINDELORA customer performance"]');if(!panel)return;
const make=(tag,cls,txt)=>{const n=document.createElement(tag);n.className=cls||'';n.textContent=txt||'';return n;};
const section=make('section',''),grid=make('div','stats'),status=make('p','muted'),refresh=make('button','action','Refresh website analytics'),details=make('details','card'),table=make('table'),body=make('tbody');
status.setAttribute('role','status');refresh.type='button';details.append(make('summary','','Daily website traffic'),table);const head=make('thead'),tr=make('tr');for(const x of ['Date (UTC)','Visits','Page views'])tr.append(make('th','',x));head.append(tr);table.append(head,body);
const snapshots={};const metrics={};for(const [key,label] of [['launch','Visits since launch'],['today','Visits today'],['week','Visits last 7 UTC calendar days'],['rolling7','Visits rolling 7 days'],['month','Visits month to date'],['pageviews','Page views month to date']]){const card=make('div','card'),v=make('button','metric','—');v.type='button';v.disabled=true;v.style.textDecoration='underline';v.style.cursor='pointer';v.setAttribute('aria-label',label+' — view breakdown');v.addEventListener('click',()=>openMetric(key,label,v));metrics[key]=v;card.append(make('div','muted',label),v);grid.append(card);}
section.append(make('h2','','KINDELORA · Website performance'),grid,status,refresh,details);panel.after(section);
const scope=document.getElementById('business');function filter(){section.hidden=panel.hidden;}if(scope)scope.addEventListener('change',filter);filter();
function openMetric(key,label,trigger){
const d=snapshots[key],dialog=document.getElementById('finance-detail');if(!d||!dialog||dialog.open)return;
const field=key==='pageviews'?'pageviews':'visits',head=document.getElementById('finance-detail-head'),body=document.getElementById('finance-detail-body');
document.getElementById('finance-detail-title').textContent='KINDELORA · '+label;
document.getElementById('finance-detail-context').textContent=d.period+' · UTC · Cloudflare Web Analytics · From '+d.from+' · To '+d.asOf;
document.getElementById('finance-detail-total').textContent=d[field].toLocaleString()+' '+field;
const row=(tag,items)=>{const tr=make('tr');for(const item of items)tr.append(make(tag,'',String(item)));return tr;};
head.replaceChildren(row('th',['Date (UTC)',label]));body.replaceChildren(...d.daily.map(r=>row('td',[r.date,r[field].toLocaleString()])));
dialog.addEventListener('close',()=>trigger.focus(),{once:true});dialog.showModal();document.getElementById('finance-detail-x').focus();
}
let busy=false;async function load(){if(busy||section.hidden)return;busy=true;refresh.disabled=true;const failures={};const results=await Promise.all(['launch','today','month','week','rolling7'].map(async period=>{try{const res=await fetch('/api/member/executive-traffic?period='+period,{credentials:'same-origin',cache:'no-store'});const d=await res.json();if(!res.ok){failures[period]=res.status===401?'Sign in with your verified owner account.':res.status===403?'This account is not authorised for Finance.':d.error==='analytics_no_observations'?'Cloudflare returned no traffic observations for this period; collection and site identity not yet verified.':d.error==='analytics_not_configured'?'Cloudflare analytics source settings are missing.':d.error==='finance_unavailable'?'Finance owner or authentication configuration unavailable.':d.error==='period_unavailable'?'Requested period exceeds supported history.':'Analytics provider unavailable or response rejected.';return null;}if(d.ok!==true||d.source!=='cloudflare_web_analytics'||d.brand!=='KIN'||d.period!==period||![d.visits,d.pageviews].every(n=>Number.isSafeInteger(n)&&n>=0)||!Number.isFinite(Date.parse(d.asOf))||!Number.isFinite(Date.parse(d.from))||Date.parse(d.from)>Date.parse(d.asOf)||!Array.isArray(d.daily)||!d.daily.every(r=>/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&[r.visits,r.pageviews].every(n=>Number.isSafeInteger(n)&&n>=0))||d.daily.reduce((a,r)=>a+r.visits,0)!==d.visits||d.daily.reduce((a,r)=>a+r.pageviews,0)!==d.pageviews){failures[period]='Analytics response failed reconciliation.';return null;}return d;}catch{failures[period]='Analytics request failed or returned invalid JSON.';return null;}}));
for(let i=0;i<5;i++){const key=['launch','today','month','week','rolling7'][i];snapshots[key]=results[i];metrics[key].disabled=!results[i];metrics[key].textContent=results[i]?.visits?.toLocaleString()??'—';}snapshots.pageviews=results[2];metrics.pageviews.disabled=!results[2];
const m=results[2];metrics.pageviews.textContent=m?.pageviews?.toLocaleString()??'—';const v=document.getElementById('kin-live-visits');if(v)v.textContent=metrics.month.textContent;const dailySource=m||results[4]||results[3]||results[0];details.querySelector('summary').textContent=dailySource?'Daily website traffic · '+dailySource.period+' (UTC)':'Daily website traffic · unavailable';body.replaceChildren();if(dailySource)for(const row of dailySource.daily){const tr=make('tr');for(const x of [row.date,row.visits,row.pageviews])tr.append(make('td','',String(x)));body.append(tr);}
status.textContent=(dailySource?'Cloudflare Web Analytics · UTC · Updated '+dailySource.asOf+' · Visits are not unique people.':'Analytics unavailable.')+Object.entries(failures).map(([period,reason])=>' · '+period+': '+reason).join('')+' · Last checked '+new Date().toISOString();refresh.disabled=false;busy=false;}
refresh.addEventListener('click',load);if(scope)scope.addEventListener('change',load);load();
})();

/* Customer journey reporting: no inferred conversions from unrelated traffic totals. */
(()=>{'use strict';
const panel=document.querySelector('[aria-label="KINDELORA customer performance"]');
if(!panel)return;
const make=(tag,cls,txt)=>{const n=document.createElement(tag);n.className=cls;n.textContent=txt;return n;};
const section=make('section','',''),grid=make('div','stats','');
section.setAttribute('aria-label','KINDELORA customer journey analytics');
section.append(make('h2','','KINDELORA · Customer journey analytics'),make('p','muted','Unavailable — verified behavioural source not connected. Website visits and account totals cannot establish session conversion.'));
for(const [label,definition] of [
 ['Immediate visitor drop-off','Immediate exits / landing sessions'],
 ['CTA click-through rate','Sessions clicking CTA / sessions exposed to CTA'],
 ['Average engagement time','Active engagement seconds / measured sessions'],
 ['50% scroll depth','Sessions reaching halfway / eligible sessions'],
 ['Registration conversion','Registered sessions / eligible sessions'],
 ['Checkout abandonment','Abandoned checkout sessions / resolved checkout sessions'],
 ['Paid membership conversion','Paid sessions / eligible sessions']
]){
 const card=make('details','card',''),summary=make('summary','',label);
 card.append(summary,make('div','metric','—'),make('p','muted','Unavailable — no verified measurement'),make('p','muted',definition));grid.append(card);
}
section.append(grid);panel.after(section);
const scope=document.getElementById('business');
const filter=()=>{section.hidden=panel.hidden;};
if(scope)scope.addEventListener('change',filter);filter();
})();

(()=>{'use strict';
const panel=document.querySelector('[aria-label="KINDELORA customer performance"]');if(!panel)return;
const el=(tag,cls,txt)=>{const n=document.createElement(tag);n.className=cls;n.textContent=txt;return n;};
const section=el('section','card',''),value=el('button','metric','—'),status=el('p','muted','Unavailable'),refresh=el('button','action','Refresh contracted MRR');
value.type=refresh.type='button';value.disabled=true;value.style.textDecoration='underline';status.setAttribute('role','status');
section.append(el('h2','','KINDELORA · Ledger-derived contracted MRR'),value,status,refresh,el('p','muted','Gross monthly equivalent; not cash receipts or provider-confirmed future collections.'));panel.after(section);
const money=n=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(n/100);
let snapshot=null,busy=false;
function valid(d){return d.ok===true&&d.brand==='KIN'&&d.source==='contracted_ledger'&&d.currency==='ZAR'&&Number.isFinite(Date.parse(d.asOf))&&Array.isArray(d.contracts)&&d.contracts.length<=10000&&d.contracts.every((r,i)=>r.record===i+1&&['monthly','annual'].includes(r.plan)&&Number.isSafeInteger(r.contract_minor)&&r.contract_minor>0&&Number.isSafeInteger(r.annualized_minor)&&r.annualized_minor===r.contract_minor*(r.plan==='monthly'?12:1))&&Number.isSafeInteger(d.annualized_minor)&&d.annualized_minor===d.contracts.reduce((s,r)=>s+r.annualized_minor,0)&&d.mrr_minor===Math.round(d.annualized_minor/12);}
async function load(){if(busy||section.hidden)return;busy=true;refresh.disabled=true;value.disabled=true;snapshot=null;value.textContent='—';status.textContent='Checking ledger…';try{const res=await fetch('/api/member/executive-mrr',{credentials:'same-origin',cache:'no-store'});if(!res.ok)throw Error();const d=await res.json();if(!valid(d))throw Error();snapshot=d;value.textContent=money(d.mrr_minor);value.disabled=false;status.textContent='Internal ledger · Updated '+d.asOf+' · Provider contract validity not independently confirmed';}catch{status.textContent='Unavailable — authorised ledger source not verified. Last attempted '+new Date().toISOString();}finally{busy=false;refresh.disabled=false;}}
value.addEventListener('click',()=>{const d=snapshot,dialog=document.getElementById('finance-detail');if(!d||!dialog||dialog.open)return;const row=(tag,items)=>{const tr=el('tr','','');for(const item of items)tr.append(el(tag,'',String(item)));return tr;};document.getElementById('finance-detail-title').textContent='KINDELORA · Contracted MRR';document.getElementById('finance-detail-context').textContent=d.asOf+' · ZAR · Annualized total divided by 12; rounded once';document.getElementById('finance-detail-total').textContent=money(d.mrr_minor)+' · '+d.contracts.length+' contracts';document.getElementById('finance-detail-head').replaceChildren(row('th',['Record','Plan','Contract amount','Annualized amount']));document.getElementById('finance-detail-body').replaceChildren(...d.contracts.map(r=>row('td',[r.record,r.plan,money(r.contract_minor),money(r.annualized_minor)])),row('td',['Total','','',money(d.annualized_minor)]));dialog.addEventListener('close',()=>value.focus(),{once:true});dialog.showModal();document.getElementById('finance-detail-x').focus();});
const scope=document.getElementById('business');function filter(){section.hidden=panel.hidden;if(!section.hidden)load();}if(scope)scope.addEventListener('change',filter);refresh.addEventListener('click',load);filter();
})();


/* Study Maven isolated finance workspace. Unconnected metrics are never zero. */
(()=>{'use strict';
const scope=document.getElementById('business'),panel=document.getElementById('overview');if(!scope||!panel)return;
const make=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;};
const section=make('section','','');section.id='study-maven-finance';section.setAttribute('aria-label','Study Maven financial performance');
const status=make('p','muted','Verified Study Maven sources not connected. Preview and pilot activity excluded.');status.setAttribute('role','status');
const grid=make('div','stats');
for(const label of ['Total registrations','Verified external accounts','Free accounts','Paid accounts','Monthly subscriptions','Annual subscriptions','Website visits','Page views','Conversion rate','Gross receipts (ZAR)','Monthly recurring revenue','Annual recurring revenue','VAT','Processing fees','Refunds','Expected net settlement','Operating expenditure']){
const card=make('div','card'),metric=make('button','metric','—');metric.type='button';metric.style.textDecoration='underline';metric.setAttribute('aria-label',label+' — source status');metric.addEventListener('click',()=>{const dialog=document.getElementById('finance-detail');if(!dialog||dialog.open)return;document.getElementById('finance-detail-title').textContent='Study Maven · '+label;document.getElementById('finance-detail-context').textContent='No authorised production source connected. Preview and synthetic data excluded.';document.getElementById('finance-detail-head').replaceChildren();document.getElementById('finance-detail-body').replaceChildren();document.getElementById('finance-detail-total').textContent='Unavailable — not a measured zero';dialog.addEventListener('close',()=>metric.focus(),{once:true});dialog.showModal();document.getElementById('finance-detail-x').focus();});card.append(make('div','muted',label),metric,make('div','muted','Source not connected'));grid.append(card);}
section.append(make('h2','','Study Maven · Customer and financial performance'),status,grid);panel.prepend(section);
const filter=()=>{section.hidden=!['all','SMV'].includes(scope.value);};scope.addEventListener('change',filter);filter();
})();
