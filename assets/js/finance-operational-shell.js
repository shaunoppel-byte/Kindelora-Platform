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

/* Verified registration metrics: independent of receipts and traffic. */
(()=>{'use strict';
 const table=document.getElementById('overview-rows')?.closest('table');
 if(!table)return;
 const section=document.createElement('section');section.setAttribute('aria-label','Verified KINDELORA registrations');
 const heading=document.createElement('h3');heading.textContent='KINDELORA · Verified active registrations';
 const status=document.createElement('p');status.setAttribute('role','status');
 const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Refresh registrations';
 section.append(heading,status,refresh);table.before(section);
 async function load(){
  refresh.disabled=true;status.textContent='Checking verified registrations…';
  try{
   const response=await fetch('/api/member/executive-registrations',{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});
   if(!response.ok)throw Error('Unavailable');
   const d=await response.json();
   if(d.ok!==true||d.source!=='verified_member_registrations'||d.brand!=='KIN'||d.period!=='month_to_date_utc'||!Number.isSafeInteger(d.verifiedCount)||d.verifiedCount<0||typeof d.asOf!=='string'||!Number.isFinite(Date.parse(d.asOf))||d.from!==d.asOf.slice(0,7)+'-01T00:00:00.000Z')throw Error('Invalid source');
   status.textContent=d.verifiedCount.toLocaleString('en-ZA')+' verified, non-disabled registrations · Month to date (UTC) · Refreshed '+new Date(d.asOf).toISOString();
  }catch{status.textContent='Verified registrations unavailable — source or owner session not available. Last attempted '+new Date().toISOString();}
  finally{refresh.disabled=false;}
 }
 refresh.addEventListener('click',load);load();
})();
