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
 const values={};let registrationSnapshot=null,generation=0,ownDialog=false;
 const ownerState=document.getElementById('finance-owner-state'),ownerSignIn=document.getElementById('finance-owner-signin');
 function setAccess(state){
 const messages={checking:'Checking KINDELORA Finance access…',unknown:'Owner access not confirmed. Sign in with your existing owner account and return to this dashboard.',guest:'Sign in required. Open secure sign-in with your existing KINDELORA owner account, then return here and refresh registrations.',forbidden:'The signed-in account is not authorised for KINDELORA Finance. Use your existing owner account.',source:'The registration source is unavailable. Owner access could not be confirmed; try refreshing later.',verified:'Owner access verified. Registration source connected; other metrics require their own verified sources.'};
 if(ownerState)ownerState.textContent=messages[state]||messages.unknown;
 if(ownerSignIn)ownerSignIn.hidden=state==='verified'||state==='checking';
 }

 const keys=['total','non_owner_enabled','non_owner_verified','free','paid','verification_rate','paid_share'];
 const ratio=(n,d)=>d?((n/d)*100).toFixed(1)+'%':'—';
 function clearSnapshot(){registrationSnapshot=null;setAccess('unknown');if(ownDialog){const dialog=document.getElementById('finance-detail');if(dialog?.open)dialog.close();ownDialog=false;for(const id of ['finance-detail-head','finance-detail-body','finance-detail-total','finance-detail-context'])document.getElementById(id)?.replaceChildren();}for(const key of keys){values[key].textContent='—';values[key].disabled=true;}}
 for(const [key,label,note] of [['total','Total registrations','Includes owner account'],['non_owner_enabled','External enabled accounts','Excludes owner; may include tests'],['non_owner_verified','External verified accounts','Email verified; may include tests'],['free','Verified accounts without PLUS','External enabled and verified; no paid-through access'],['paid','PLUS paid-through accounts','External enabled and verified; includes cancelled until expiry'],['verification_rate','Email verification rate','Verified / enabled external accounts; snapshot, not cohort conversion'],['paid_share','Paid membership share','Paid-through / verified enabled external accounts; not visitor conversion']]){
 const card=el('div','card'),value=el('button','metric','—');if(value.tagName==='BUTTON'){value.type='button';value.disabled=true;value.style.textDecoration='underline';value.addEventListener('click',()=>openRegistration(key,label,value));}values[key]=value;card.append(el('div','muted',label),value,el('div','muted',note));grid.append(card);}
 const controls=el('div','controls');controls.append(refresh);section.append(heading,grid,status,controls);panel.prepend(section);
 const scope=document.getElementById('business');const filter=()=>{if(scope)section.hidden=scope.value!=='all'&&scope.value!=='KIN'&&scope.value.toLowerCase()!=='kindelora';};if(scope){scope.addEventListener('change',filter);filter();}
 function openRegistration(key,label,trigger){const d=registrationSnapshot,dialog=document.getElementById('finance-detail');if(!d||!dialog||dialog.open)return;const rows=d.accounts.filter(r=>key==='verification_rate'?(!r.owner&&r.enabled):key==='paid_share'?(!r.owner&&r.enabled&&r.verified):key==='total'||(!r.owner&&r.enabled&&(key==='non_owner_enabled'||(r.verified&&(key==='non_owner_verified'||(key==='paid'&&r.paid_through)||(key==='free'&&!r.paid_through))))));const row=(tag,items)=>{const tr=el('tr');for(const item of items)tr.append(el(tag,'',String(item)));return tr;};document.getElementById('finance-detail-title').textContent='KINDELORA · '+label;document.getElementById('finance-detail-context').textContent='All-time account snapshot · '+d.asOf+' · Anonymous record numbers; may include tests';const numerator=key==='verification_rate'?rows.filter(r=>r.verified).length:key==='paid_share'?rows.filter(r=>r.paid_through).length:null;document.getElementById('finance-detail-total').textContent=numerator===null?String(rows.length)+' accounts':ratio(numerator,rows.length)+' · '+numerator+' of '+rows.length+' accounts';document.getElementById('finance-detail-head').replaceChildren(row('th',['Snapshot record','Account type','Enabled','Email verified','PLUS paid-through']));document.getElementById('finance-detail-body').replaceChildren(...rows.map(r=>row('td',[r.record,r.owner?'Owner':'External',r.enabled?'Yes':'No',r.verified?'Yes':'No',r.paid_through?'Yes':'No'])));dialog.addEventListener('close',()=>{ownDialog=false;trigger.focus();},{once:true});dialog.showModal();ownDialog=true;document.getElementById('finance-detail-x').focus();}
 let busy=false;
 async function load(){if(busy||section.hidden||document.hidden)return;busy=true;const ticket=++generation;clearSnapshot();refresh.disabled=true;status.textContent='Checking registration source…';setAccess('checking');let failure='unknown';
 try{const res=await fetch('/api/member/executive-member-count',{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});if(!res.ok){failure=res.status===401?'guest':res.status===403?'forbidden':res.status===503?'source':'unknown';throw Error('Unavailable');}const d=await res.json(),c=d.counts;if(d.ok!==true||d.source!=='members'||!c||![c.total,c.non_owner_enabled,c.non_owner_verified].every(n=>Number.isSafeInteger(n)&&n>=0)||c.non_owner_verified>c.non_owner_enabled||c.non_owner_enabled>c.total||!Number.isFinite(Date.parse(d.asOf)))throw Error('Invalid source');
 if(ticket!==generation||section.hidden||document.hidden)return;const a=d.accounts;registrationSnapshot=Array.isArray(a)&&a.length===c.total&&a.every(r=>r&&Number.isSafeInteger(r.record)&&r.record>0&&['owner','enabled','verified','paid_through'].every(k=>typeof r[k]==='boolean'))&&new Set(a.map(r=>r.record)).size===a.length&&a.filter(r=>!r.owner&&r.enabled).length===c.non_owner_enabled&&a.filter(r=>!r.owner&&r.enabled&&r.verified).length===c.non_owner_verified?d:null;for(const key of ['total','non_owner_enabled','non_owner_verified']){values[key].textContent=String(c[key]);values[key].disabled=!registrationSnapshot;}for(const key of ['free','paid']){values[key].disabled=!registrationSnapshot;values[key].textContent=registrationSnapshot?String(a.filter(r=>!r.owner&&r.enabled&&r.verified&&r.paid_through===(key==='paid')).length):'—';}if(registrationSnapshot){const paid=a.filter(r=>!r.owner&&r.enabled&&r.verified&&r.paid_through).length;for(const [key,n,den] of [['verification_rate',c.non_owner_verified,c.non_owner_enabled],['paid_share',paid,c.non_owner_verified]]){values[key].textContent=ratio(n,den);values[key].disabled=den===0;}}status.textContent='Live registration source connected · Updated '+new Date(d.asOf).toLocaleString();setAccess('verified');}
 catch{if(ticket!==generation||section.hidden||document.hidden)return;clearSnapshot();setAccess(failure);const message={guest:'Registration counts unavailable — owner sign-in required.',forbidden:'Registration counts unavailable — signed-in account is not authorised.',source:'Registration counts unavailable — source unavailable; owner access not confirmed.'}[failure]||'Registration counts unavailable — owner session or source not available.';status.textContent=message+' Last attempted '+new Date().toISOString();}finally{busy=false;refresh.disabled=false;if(ticket!==generation&&!section.hidden&&!document.hidden)load();}}
 refresh.addEventListener('click',load);if(scope)scope.addEventListener('change',()=>{generation++;clearSnapshot();if(!section.hidden)load();});document.addEventListener('visibilitychange',()=>{if(document.hidden){generation++;clearSnapshot();}else load();});window.addEventListener('pagehide',()=>{generation++;clearSnapshot();});window.addEventListener('pageshow',e=>{if(e.persisted)load();});load();setInterval(()=>{if(!document.hidden)load();},60000);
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

/* Opt-in marketing page-view estimates are distinct from site visits and customer counts. */
(()=>{'use strict';
 const panel=document.querySelector('[aria-label="KINDELORA customer performance"]');if(!panel)return;
 const el=(tag,text,cls)=>Object.assign(document.createElement(tag),{textContent:text,className:cls||''});
 const section=el('section',''),card=el('div','','card'),value=el('span','—','metric'),status=el('p','Marketing measurement unavailable.','muted'),refresh=el('button','Refresh introduction page views','action');
 section.setAttribute('aria-label','KINDELORA public introduction measurement');
 status.setAttribute('role','status');refresh.type='button';
 card.append(el('h3','Opt-in introduction page-view estimate'),value,status,refresh);
 section.append(card);panel.after(section);
 const filter=document.getElementById('business');let generation=0;
 const clear=()=>{value.textContent='—';status.textContent='Marketing measurement unavailable.';};
 const show=()=>{section.hidden=panel.hidden;if(section.hidden){generation++;clear();}};
 async function load(){
  show();if(section.hidden||document.hidden)return;const ticket=++generation;clear();refresh.disabled=true;
  try{
   const r=await fetch('/api/member/executive-traffic?period=month&source=marketing',{credentials:'same-origin',cache:'no-store'});
   const d=await r.json();
   if(ticket!==generation||section.hidden||document.hidden)return;
   if(!r.ok||d.ok!==true||d.source!=='cloudflare_analytics_engine'||d.scope!=='public-introduction-consented-only'||d.brand!=='KIN'||d.period!=='month'||d.visits!==null||d.observedRecordsOnly!==true||!Number.isSafeInteger(d.estimatedPageviews)||d.estimatedPageviews<1||!Number.isFinite(Date.parse(d.observedFrom))||!Number.isFinite(Date.parse(d.asOf)))throw Error('unavailable');
   value.textContent=d.estimatedPageviews.toLocaleString();
   status.textContent='Observed opt-in introduction page views only · '+(d.partialCoverage?'Partial coverage · ':'')+'From '+d.observedFrom+' to '+d.asOf+' · Not visits or people.';
  }catch{if(ticket===generation)clear();}
  finally{if(ticket===generation)refresh.disabled=false;}
 }
 refresh.addEventListener('click',load);filter?.addEventListener('change',load);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){generation++;clear();refresh.disabled=false;}else void load();});
 window.addEventListener('pagehide',()=>{generation++;clear();refresh.disabled=false;});
 window.addEventListener('pageshow',e=>{if(e.persisted)void load();});
 load();
})();

/* Owner-only aggregate homepage request estimates, never unique visitors or conversion. */
(()=>{'use strict';
 const panel=document.querySelector('[aria-label="KINDELORA customer performance"]');if(!panel)return;
 const el=(tag,text='',cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls});
 const section=el('section'),card=el('div','','card'),value=el('button','—','metric'),status=el('p','Select a reporting period and refresh.','muted');
 const refresh=el('button','Refresh homepage requests','action'),period=el('select'),label=el('label','Reporting period (UTC) ');
 section.setAttribute('aria-label','KINDELORA homepage request estimates');status.setAttribute('role','status');
 value.type=refresh.type='button';value.disabled=true;value.setAttribute('aria-label','Estimated successful homepage requests — view daily breakdown');
 for(const [key,name] of [['launch','Since launch (available window)'],['month','Month to date'],['week','Last 7 UTC calendar days'],['rolling7','Rolling 7 days'],['today','Today']]){
  const option=el('option',name);option.value=key;period.append(option);
 }
 period.value='launch';label.append(period);
 const details=el('details'),summary=el('summary','Daily homepage request breakdown'),table=el('table'),head=el('thead'),body=el('tbody');
 const row=(tag,items)=>{const r=el('tr');for(const x of items)r.append(el(tag,String(x)));return r;};
 head.append(row('th',['Date (UTC)','Estimated requests','Sampled records']));table.append(head,body);details.append(summary,table);details.hidden=true;
 card.append(el('h3','Estimated successful homepage requests'),value,label,refresh,status,
  el('p','HTTP 200 responses for the KINDELORA homepage only. Includes repeat, automated and test requests. Not people, visits, page views or a conversion denominator. Missing dates are not measured zeros.','muted'),details);
 section.append(card);panel.after(section);
 const business=document.getElementById('business');let generation=0,active=null;
 const initial='Select a reporting period and refresh.';
 function clear(message=initial){generation++;active?.abort();active=null;value.textContent='—';value.disabled=true;refresh.disabled=false;body.replaceChildren();details.open=false;details.hidden=true;status.textContent=message;}
 function filter(){section.hidden=panel.hidden;clear();}
 const iso=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
 const positive=n=>Number.isSafeInteger(n)&&n>0;
 function valid(d,requested){
  if(d?.ok!==true||d.brand!=='KIN'||d.source!=='cloudflare_http_request_estimate'||d.scope!=='KIN-homepage-http-200'||d.period!==requested||
   d.visits!==null||d.pageviews!==null||d.uniqueVisitors!==null||d.observedRecordsOnly!==true||
   ![d.from,d.observedFrom,d.asOf].every(iso)||d.from>d.observedFrom||d.observedFrom>=d.asOf||d.partialCoverage!==(d.from!==d.observedFrom)||
   Date.parse(d.asOf)-Date.parse(d.observedFrom)>30*86400000||!positive(d.sampledRecords)||!positive(d.estimatedSuccessfulHomepageRequests)||
   !Array.isArray(d.daily)||d.daily.length<1||d.daily.length>31)return false;
  const last=new Date(Date.parse(d.asOf)-1).toISOString().slice(0,10);
  return d.daily.every((r,i)=>r&&typeof r.date==='string'&&iso(r.date+'T00:00:00.000Z')&&r.date>=d.observedFrom.slice(0,10)&&r.date<=last&&(!i||r.date>d.daily[i-1].date)&&positive(r.sampledRecords)&&positive(r.estimatedSuccessfulHomepageRequests)&&r.estimatedSuccessfulHomepageRequests>=r.sampledRecords)&&
   d.daily.reduce((n,r)=>n+r.sampledRecords,0)===d.sampledRecords&&d.daily.reduce((n,r)=>n+r.estimatedSuccessfulHomepageRequests,0)===d.estimatedSuccessfulHomepageRequests;
 }
 async function load(){
  if(section.hidden||document.hidden||active)return;
  clear('Checking homepage request source…');const ticket=generation,controller=new AbortController(),requested=period.value;active=controller;refresh.disabled=true;
  try{
   const r=await fetch('/api/member/executive-traffic?brand=KIN&source=homepage-requests&period='+encodeURIComponent(requested),{credentials:'same-origin',cache:'no-store',signal:controller.signal});
   const d=await r.json();if(ticket!==generation||section.hidden||document.hidden)return;
   if(!r.ok||!valid(d,requested))throw Error('unavailable');
   value.textContent=d.estimatedSuccessfulHomepageRequests.toLocaleString();value.disabled=false;
   body.replaceChildren(...d.daily.map(r=>row('td',[r.date,r.estimatedSuccessfulHomepageRequests.toLocaleString(),r.sampledRecords.toLocaleString()])));
   details.hidden=false;status.textContent='Cloudflare sampled HTTP request estimate · '+(d.partialCoverage?'Partial reporting window · ':'')+'Query interval '+d.observedFrom+' to '+d.asOf+' · '+d.sampledRecords.toLocaleString()+' sampled records · Observed dates only.';
  }catch{if(ticket===generation)clear('Homepage request measurement unavailable — not a measured zero.');}
  finally{if(ticket===generation){active=null;refresh.disabled=false;}}
 }
 value.addEventListener('click',()=>{if(!value.disabled&&!details.hidden)details.open=true;});
 refresh.addEventListener('click',load);period.addEventListener('change',()=>clear());business?.addEventListener('change',filter);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
 window.addEventListener('pagehide',()=>clear());window.addEventListener('pageshow',e=>{if(e.persisted)clear();});filter();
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
const grid=make('div','stats'),metrics=new Map();let snapshot=null,generation=0;
for(const label of ['Total registrations','Verified external accounts','Free accounts','Paid accounts','Monthly subscriptions','Annual subscriptions','Website visits','Page views','Conversion rate','Gross receipts (ZAR)','Monthly recurring revenue','Annual recurring revenue','VAT','Processing fees','Refunds','Expected net settlement','Operating expenditure']){
const card=make('div','card'),metric=make('button','metric','—');metrics.set(label,metric);metric.type='button';metric.style.textDecoration='underline';metric.setAttribute('aria-label',label+' — source status');metric.addEventListener('click',()=>{const dialog=document.getElementById('finance-detail');if(!dialog||dialog.open)return;document.getElementById('finance-detail-title').textContent='Study Maven · '+label;document.getElementById('finance-detail-context').textContent='No authorised production source connected. Preview and synthetic data excluded.';document.getElementById('finance-detail-head').replaceChildren();document.getElementById('finance-detail-body').replaceChildren();document.getElementById('finance-detail-total').textContent='Unavailable — not a measured zero';if(snapshot&&['Website visits','Page views'].includes(label)){const field=label==='Website visits'?'visits':'pageviews';const row=(tag,items)=>{const tr=make('tr','','');for(const item of items)tr.append(make(tag,'',String(item)));return tr;};document.getElementById('finance-detail-context').textContent='Month to date · UTC · Cloudflare · '+snapshot.asOf;document.getElementById('finance-detail-head').append(row('th',['Date (UTC)',label]));document.getElementById('finance-detail-body').append(...snapshot.daily.map(r=>row('td',[r.date,r[field]])));document.getElementById('finance-detail-total').textContent=String(snapshot[field]);}dialog.addEventListener('close',()=>metric.focus(),{once:true});dialog.showModal();document.getElementById('finance-detail-x').focus();});card.append(make('div','muted',label),metric,make('div','muted','Source not connected'));grid.append(card);}
section.append(make('h2','','Study Maven · Customer and financial performance'),status,grid);panel.prepend(section);
async function load(){const ticket=++generation;snapshot=null;for(const label of ['Website visits','Page views'])metrics.get(label).textContent='—';if(section.hidden)return;try{const res=await fetch('/api/member/executive-traffic?brand=SMV&period=month',{credentials:'same-origin',cache:'no-store'});const d=await res.json(),valid=n=>Number.isSafeInteger(n)&&n>=0;if(!res.ok||d.ok!==true||d.brand!=='SMV'||d.source!=='cloudflare_web_analytics'||d.period!=='month'||!Number.isFinite(Date.parse(d.asOf))||!Array.isArray(d.daily)||!d.daily.length||!d.daily.every(r=>/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&valid(r.visits)&&valid(r.pageviews))||new Set(d.daily.map(r=>r.date)).size!==d.daily.length||!valid(d.visits)||!valid(d.pageviews)||d.daily.reduce((a,r)=>a+r.visits,0)!==d.visits||d.daily.reduce((a,r)=>a+r.pageviews,0)!==d.pageviews)throw Error();if(ticket!==generation)return;snapshot=d;for(const [label,key] of [['Website visits','visits'],['Page views','pageviews']]){metrics.get(label).textContent=d[key].toLocaleString();metrics.get(label).parentElement.lastElementChild.textContent='Month to date · UTC';}status.textContent='Website analytics connected · '+d.asOf+' · Other sources unavailable';}catch{if(ticket===generation){status.textContent='Study Maven sources unavailable — no measured zero';for(const label of ['Website visits','Page views'])metrics.get(label).parentElement.lastElementChild.textContent='Source not connected';}}}
const filter=()=>{section.hidden=!['all','SMV'].includes(scope.value);load();};scope.addEventListener('change',filter);filter();
})();


// Group trial conversion dashboard. Company isolation; unavailable is never zero.
(()=>{'use strict';
const by=id=>document.getElementById(id),scope=by('business'),panel=by('overview');
if(!scope||!panel)return;
const brands={KIN:'KINDELORA',VEL:'VELORA',KDR:'KINDRA',SMV:'Study Maven'};
const make=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
const container=make('section','','');container.id='group-trial-conversions';container.append(make('h2','','7-day trial · Conversion and forecasting'),make('p','muted','Verified trial cohorts only. Conversion % uses trials observed for seven days after their agreed first billing date. Forecasts are estimates, not revenue or guaranteed payments.'));
const labels={opted_in:'Trial opt-ins',started:'Verified trials started',active:'Active free trials',converted:'Converted to paid',matured:'Matured trials',conversion_percent:'Trial conversion rate',cancelled:'Trial cancellations',projected_active_conversions:'Projected paying customers',projected_active_gross_minor:'Projected first charges (ZAR)'};
const money=n=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(n/100);
const fmt=(k,n)=>n===null||n===undefined?'—':k==='conversion_percent'?n.toFixed(2)+'%':k==='projected_active_gross_minor'?money(n):n.toLocaleString('en-ZA');
const count=n=>Number.isSafeInteger(n)&&n>=0;
function validStats(r){return r&&['opted_in','started','active','converted','matured','matured_converted','cancelled','pending_setup','awaiting_observation','active_due_minor'].every(k=>count(r[k]))&&r.started<=r.opted_in&&r.active<=r.started&&r.converted<=r.started&&r.cancelled<=r.started&&r.matured<=r.started&&r.matured+r.awaiting_observation===r.started&&r.matured_converted<=Math.min(r.matured,r.converted)&&r.conversion_percent===(r.matured?Math.round(r.matured_converted/r.matured*10000)/100:null)&&(r.projected_active_conversions===null||Number.isFinite(r.projected_active_conversions)&&r.projected_active_conversions>=0&&r.projected_active_conversions<=r.active)&&(r.projected_active_gross_minor===null||count(r.projected_active_gross_minor)&&r.projected_active_gross_minor<=r.active_due_minor);}
function valid(d,brand){return d?.ok===true&&d.brand===brand&&d.source==='verified_trial_ledger'&&d.currency==='ZAR'&&d.observation_days===7&&Number.isFinite(Date.parse(d.asOf))&&validStats(d.total)&&['monthly','annual'].every(p=>validStats(d.plans?.[p]))&&Array.isArray(d.cohorts)&&d.cohorts.length<=10000&&d.cohorts.every(r=>validStats(r)&&/^\d{4}-\d{2}$/.test(r.month)&&['monthly','annual'].includes(r.plan))&&['opted_in','started','active','converted','matured','matured_converted','cancelled','pending_setup','awaiting_observation','active_due_minor'].every(k=>d.total[k]===d.plans.monthly[k]+d.plans.annual[k]&&d.total[k]===d.cohorts.reduce((s,r)=>s+r[k],0));}
const states=[];
for(const [brand,name] of Object.entries(brands)){
 const section=make('section','',''),grid=make('div','stats',''),status=make('p','muted','Verified trial source not connected.'),refresh=make('button','action','Refresh trial metrics');
 status.setAttribute('role','status');refresh.type='button';section.append(make('h3','',name+' · Trial performance'),status,grid,refresh);container.append(section);
 let snapshot=null,generation=0;const metrics={};
 const row=(tag,items)=>{const tr=make('tr','','');for(const item of items)tr.append(make(tag,'',String(item)));return tr;};
 for(const [key,label] of Object.entries(labels)){
  const card=make('div','card',''),v=make('button','metric','—');v.type='button';v.disabled=true;v.style.textDecoration='underline';v.setAttribute('aria-label',name+' '+label+' — view cohort breakdown');metrics[key]=v;card.append(make('div','muted',label),v);grid.append(card);
  v.addEventListener('click',()=>{const d=snapshot,dialog=by('finance-detail');if(!d||!dialog||dialog.open)return;by('finance-detail-title').textContent=name+' · '+label;by('finance-detail-context').textContent='UTC monthly cohorts by trial start (opt-in date if not started) · Updated '+d.asOf+' · Conversion window: seven days after first scheduled charge';by('finance-detail-total').textContent=fmt(key,d.total[key]);by('finance-detail-head').replaceChildren(row('th',['Cohort','Plan','Opt-ins','Started','Matured','Paid conversions','Conversion %',label]));by('finance-detail-body').replaceChildren(...d.cohorts.map(r=>row('td',[r.month,r.plan,r.opted_in,r.started,r.matured,r.converted,fmt('conversion_percent',r.conversion_percent),fmt(key,r[key])])));dialog.addEventListener('close',()=>v.focus(),{once:true});dialog.showModal();by('finance-detail-x').focus();});
 }
 async function load(){const ticket=++generation;snapshot=null;for(const v of Object.values(metrics)){v.disabled=true;v.textContent='—';}if(section.hidden)return;refresh.disabled=true;status.textContent='Checking verified trial source…';try{const response=await fetch('/api/member/executive-trials?'+new URLSearchParams({brand}),{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});const d=await response.json();if(!response.ok)throw Error(response.status===401?'sign-in':response.status===403?'not-owner':response.status===503?'source':'unavailable');if(!valid(d,brand))throw Error('unavailable');if(ticket!==generation)return;snapshot=d;for(const [key,v] of Object.entries(metrics)){v.textContent=fmt(key,d.total[key]);v.disabled=false;}status.textContent='Verified trial ledger · Updated '+d.asOf+' · '+d.total.awaiting_observation+' trials still within observation window. Forecasts use observed rates per plan; unavailable when no mature cohort exists.';}catch(error){if(ticket===generation)status.textContent=error.message==='sign-in'?'Sign in with the verified owner account to check trial metrics.':error.message==='not-owner'?'This account is not authorised to view trial metrics.':error.message==='source'?'Unavailable — verified trial and first-payment sources not connected. Not a measured zero.':'Trial metrics unavailable — response could not be verified. Not a measured zero.';}finally{if(ticket===generation)refresh.disabled=false;}}
 refresh.addEventListener('click',load);states.push({brand,section,load});
}
panel.prepend(container);
function filter(){const selected=scope.value;container.hidden=selected!=='all'&&!Object.hasOwn(brands,selected);for(const s of states){s.section.hidden=selected!=='all'&&selected!==s.brand;s.load();}}
scope.addEventListener('change',filter);filter();
})();

/* P0 first-customer evidence; candidate counts never certify genuine customer identity. */
(()=>{'use strict';
 const panel=document.querySelector('[aria-label="KINDELORA customer performance"]');if(!panel)return;
 const el=(tag,txt)=>{const n=document.createElement(tag);n.textContent=txt;return n;};
 const section=el('section',''),value=el('p','—'),status=el('p','Awaiting verified source'),refresh=el('button','Refresh first-customer evidence');
 section.className='card';value.className='metric';status.setAttribute('role','status');refresh.type='button';
 section.append(el('h2','KINDELORA · First paying customer evidence'),value,status,refresh,el('p','Distinct external verified accounts with current paid-through membership and a linked verified positive PayFast receipt. Known QA prefixes excluded. Owner review must exclude any other test accounts before confirming the milestone.'));
 panel.after(section);const scope=document.getElementById('business');let generation=0,controller;
 function clear(){generation++;controller?.abort();value.textContent='—';status.textContent='Awaiting verified source';refresh.disabled=false;}
 async function load(){clear();if(panel.hidden||document.hidden)return;const ticket=generation;controller=new AbortController();refresh.disabled=true;
 try{const r=await fetch('/api/member/executive-first-customer',{credentials:'same-origin',cache:'no-store',signal:controller.signal});const d=await r.json();if(!r.ok||d.ok!==true||d.brand!=='KIN'||d.source!=='verified_payment_membership_candidates'||d.manual_customer_classification_required!==true||!Number.isSafeInteger(d.count)||d.count<0||!Number.isFinite(Date.parse(d.asOf)))throw Error();if(ticket!==generation||panel.hidden||document.hidden)return;value.textContent=String(d.count);status.textContent='Payment-backed candidates · '+d.asOf+' · Not a certified genuine customer count';}catch{if(ticket===generation)status.textContent='Unavailable — owner session or verified ledger not available';}finally{if(ticket===generation)refresh.disabled=false;}}
 function filter(){section.hidden=panel.hidden;if(section.hidden)clear();else load();}
 refresh.addEventListener('click',load);scope?.addEventListener('change',filter);document.addEventListener('visibilitychange',()=>document.hidden?clear():filter());window.addEventListener('pagehide',clear);window.addEventListener('pageshow',filter);filter();
})();

(()=>{'use strict';const panel=document.querySelector('[aria-label="KINDELORA customer performance"]');if(!panel)return;
 const el=(tag,txt)=>{const n=document.createElement(tag);n.textContent=txt;return n;};
 const section=el('section',''),status=el('p','—'),refresh=el('button','Refresh campaign page views'),grid=el('div','');grid.className='stats';refresh.type='button';status.setAttribute('role','status');
 const values={};for(const c of ['tiktok','facebook','instagram','whatsapp']){const card=el('div','');card.className='card';const v=el('p','—');v.className='metric';values[c]=v;card.append(el('h3',c),v);grid.append(card);}
 section.append(el('h2','KINDELORA · Campaign page views'),grid,status,refresh,el('p','Rolling seven days. Campaign destinations, not verified referral channels or unique visitors. Missing observations are unavailable. No paid conversion attribution.'));panel.after(section);
 let generation=0;function clear(){generation++;for(const v of Object.values(values))v.textContent='—';status.textContent='Awaiting source';refresh.disabled=false;}
 async function load(){clear();section.hidden=panel.hidden;if(section.hidden||document.hidden)return;const ticket=generation;refresh.disabled=true;try{const r=await fetch('/api/member/executive-campaigns',{credentials:'same-origin',cache:'no-store'}),d=await r.json();if(!r.ok||d.ok!==true||d.brand!=='KIN'||d.source!=='cloudflare_campaign_pageviews'||!Number.isFinite(Date.parse(d.asOf))||!Number.isFinite(Date.parse(d.from))||Object.keys(values).some(k=>!(d.counts?.[k]===null||Number.isSafeInteger(d.counts?.[k])&&d.counts[k]>=0)))throw Error();if(ticket!==generation||document.hidden||panel.hidden)return;for(const k of Object.keys(values))values[k].textContent=d.counts[k]===null?'—':String(d.counts[k]);status.textContent='Cloudflare reported page views · '+d.from+' to '+d.asOf;}catch{if(ticket===generation)status.textContent='Unavailable — owner access or provider source not verified';}finally{if(ticket===generation)refresh.disabled=false;}}
 refresh.addEventListener('click',load);document.getElementById('business')?.addEventListener('change',load);document.addEventListener('visibilitychange',()=>document.hidden?clear():load());window.addEventListener('pagehide',clear);window.addEventListener('pageshow',load);load();
})();

/* P0 checkout evidence: order cohort, never claim actual handover or abandonment. */
(()=>{'use strict';
 const panel=document.querySelector('[aria-label="KINDELORA customer performance"]');if(!panel)return;
 const el=(tag,txt)=>{const n=document.createElement(tag);n.textContent=txt;return n;};
 const section=el('section',''),grid=el('div',''),status=el('p','Awaiting source'),refresh=el('button','Refresh checkout evidence');
 grid.className='stats';refresh.type='button';status.setAttribute('role','status');
 const labels={prepared:'Prepared checkout orders',customers:'Distinct accounts preparing orders',pending_open:'Pending · quote current',pending_elapsed:'Pending · quote elapsed',verified_paid:'Verified paid orders',paid_unverified:'Paid status · receipt unverified',failed_cancelled:'Failed or cancelled orders',refunded:'Refunded orders'};
 const values={};for(const [key,label] of Object.entries(labels)){const card=el('div',''),v=el('p','—');card.className='card';v.className='metric';values[key]=v;card.append(el('h3',label),v);grid.append(card);}
 section.append(el('h2','KINDELORA · Immediate checkout evidence'),grid,status,refresh,el('p','Rolling seven-day order cohort, not a count of checkout clicks or PayFast handovers. Elapsed pending quotes do not prove abandonment. Excludes owner and known QA prefixes; other test accounts require owner review. No trial conversion or bank settlement claimed.'));panel.after(section);
 let generation=0,controller;function clear(){generation++;controller?.abort();for(const v of Object.values(values))v.textContent='—';status.textContent='Awaiting verified source';refresh.disabled=false;}
 async function load(){clear();section.hidden=panel.hidden;if(section.hidden||document.hidden)return;const ticket=generation;controller=new AbortController();refresh.disabled=true;try{const r=await fetch('/api/member/executive-checkout-evidence',{credentials:'same-origin',cache:'no-store',signal:controller.signal}),d=await r.json();if(!r.ok||d.ok!==true||d.brand!=='KIN'||d.source!=='immediate_checkout_order_cohort'||d.manual_customer_classification_required!==true||!Number.isFinite(Date.parse(d.asOf))||!Number.isFinite(Date.parse(d.from))||Object.keys(values).some(k=>!Number.isSafeInteger(d.counts?.[k])||d.counts[k]<0))throw Error();if(ticket!==generation||document.hidden||panel.hidden)return;for(const k of Object.keys(values))values[k].textContent=String(d.counts[k]);status.textContent='Verified ledger observation · '+d.from+' to '+d.asOf;}catch{if(ticket===generation)status.textContent='Unavailable — owner access or verified ledger not available. Not a measured zero.';}finally{if(ticket===generation)refresh.disabled=false;}}
 refresh.addEventListener('click',load);document.getElementById('business')?.addEventListener('change',load);document.addEventListener('visibilitychange',()=>document.hidden?clear():load());window.addEventListener('pagehide',clear);window.addEventListener('pageshow',load);load();
})();
