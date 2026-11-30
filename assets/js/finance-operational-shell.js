(()=>{'use strict';const by=id=>document.getElementById(id);document.querySelectorAll('[data-tab]').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('[data-tab]').forEach(b=>b.removeAttribute('aria-current'));btn.setAttribute('aria-current','page');document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('active',p.id===btn.dataset.tab));by('page-title').textContent=btn.textContent.trim().slice(2);document.querySelector('header.top').dataset.financeScene=['analytics','reporting'].includes(btn.dataset.tab)?'skyline':'globe';}));for(const id of ['overview-rows','invoice-rows','analytics-table','report-rows']){const body=by(id);const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=body.closest('table').querySelectorAll('thead th').length;td.className='empty';td.textContent='Verified source not connected — records unavailable';tr.append(td);body.replaceChildren(tr);}for(const id of ['analytics-bars','analytics-legend','analytics-trend','analytics-checks'])by(id).textContent='Verified source not connected';for(const id of ['report-preview','report-pdf','report-print','report-export','finance-ask','finance-copy-answer','copy-review','analytics-refresh']){const b=by(id);if(b){b.disabled=true;b.title='Requires verified source connection';}}document.querySelectorAll('[data-ask]').forEach(b=>b.disabled=true);})();
(()=>{'use strict';const by=id=>document.getElementById(id),cards=[...document.querySelectorAll('[data-traffic-company]')],dialog=by('finance-detail');const filter=()=>{const scope=by('business').value;for(const card of cards)card.hidden=scope!=='all'&&card.dataset.trafficCompany!==scope;};by('business').addEventListener('change',filter);filter();for(const card of cards)card.addEventListener('click',()=>{by('finance-detail-title').textContent=card.dataset.trafficName+' · website visits';by('finance-detail-context').textContent=by('traffic-period').value+' · UTC · Analytics source not connected';by('finance-detail-head').replaceChildren();by('finance-detail-body').replaceChildren();by('finance-detail-total').textContent='Unavailable — no verified measurements';dialog.showModal();dialog.addEventListener('close',()=>card.focus(),{once:true});by('finance-detail-x').focus();});for(const id of ['finance-detail-x','finance-detail-close'])by(id).addEventListener('click',()=>dialog.close());})();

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
 section.append(heading,status,refresh);table.before(section);
 const money=n=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(n/100);
 const valid=n=>Number.isSafeInteger(n)&&n>=0;
 async function load(){
 refresh.disabled=true;status.textContent='Checking verified receipts…';
 const now=new Date(),from=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString().slice(0,10),to=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()+1)).toISOString().slice(0,10);
 try{
 const response=await fetch('/api/member/executive-receipts?'+new URLSearchParams({from,to}),{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});
 if(!response.ok)throw new Error('Unavailable');
 const data=await response.json(),r=data.receipts;
 if(data.ok!==true||data.source!=='verified_payfast_receipts'||!r||r.brand!=='KIN'||r.currency!=='ZAR'||r.from!==from||r.to!==to||!valid(r.gross_minor)||!valid(r.receipt_count)||typeof data.asOf!=='string'||!Number.isFinite(Date.parse(data.asOf)))throw new Error('Invalid source');
 status.textContent=money(r.gross_minor)+' · '+r.receipt_count+' verified receipts · Month to date (UTC) · Refreshed '+new Date(data.asOf).toISOString()+' · Fees and bank settlement unavailable';
 }catch{status.textContent='Verified receipts unavailable — source or owner session not available. Last attempted '+new Date().toISOString();}
 finally{refresh.disabled=false;}
 }
 refresh.addEventListener('click',load);load();
})();

(()=>{'use strict';
 const panel=document.getElementById('overview');if(!panel)return;
 const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;};
 const section=el('section',''),heading=el('h2','','KINDELORA · Customer performance'),status=el('p','muted'),refresh=el('button','action','Refresh registrations'),grid=el('div','stats');
 section.setAttribute('aria-label','KINDELORA customer performance');status.setAttribute('role','status');refresh.type='button';
 const values={};
 for(const [key,label,note] of [['total','Total registrations','Includes owner account'],['non_owner_enabled','External enabled accounts','Excludes owner; may include tests'],['non_owner_verified','External verified accounts','Email verified; may include tests'],['free','Free customers','Classification not yet verified'],['paid','Paid subscribers','Subscription source not yet verified'],['visitors','Website visitors','Analytics source not yet connected'],['mrr','Monthly recurring revenue','Revenue source not yet verified']]){
 const card=el('div','card'),value=el('div','metric','—');values[key]=value;card.append(el('div','muted',label),value,el('div','muted',note));grid.append(card);}
 const controls=el('div','controls');controls.append(refresh);section.append(heading,grid,status,controls);panel.prepend(section);
 const scope=document.getElementById('business');const filter=()=>{if(scope)section.hidden=scope.value!=='all'&&scope.value!=='KIN'&&scope.value.toLowerCase()!=='kindelora';};if(scope){scope.addEventListener('change',filter);filter();}
 let busy=false;
 async function load(){if(busy||section.hidden)return;busy=true;refresh.disabled=true;status.textContent='Checking registration source…';
 try{const res=await fetch('/api/member/executive-member-count',{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});if(!res.ok)throw Error('Unavailable');const d=await res.json(),c=d.counts;if(d.ok!==true||d.source!=='members'||!c||![c.total,c.non_owner_enabled,c.non_owner_verified].every(n=>Number.isSafeInteger(n)&&n>=0)||c.non_owner_verified>c.non_owner_enabled||c.non_owner_enabled>c.total||!Number.isFinite(Date.parse(d.asOf)))throw Error('Invalid source');
 for(const key of ['total','non_owner_enabled','non_owner_verified'])values[key].textContent=String(c[key]);status.textContent='Live registration source connected · Updated '+new Date(d.asOf).toLocaleString();}
 catch{for(const key of Object.keys(values))values[key].textContent='—';status.textContent='Registration counts unavailable — owner session or source not available.';}finally{busy=false;refresh.disabled=false;}}
 refresh.addEventListener('click',load);if(scope)scope.addEventListener('change',load);load();setInterval(()=>{if(!document.hidden)load();},60000);
})();
