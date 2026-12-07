(()=>{
 'use strict';
 const by=id=>document.getElementById(id),status=by('payment-status'),rows=by('payment-rows'),table=by('payment-table'),login=by('payment-login'),refresh=by('payment-refresh');
 let generation=0,loading=false,pending=false;
 const visible=()=>!document.hidden&&navigator.onLine!==false;
 const current=seq=>seq===generation&&visible();
 function clear(message){generation++;rows.replaceChildren();table.hidden=true;login.hidden=true;refresh.disabled=true;status.textContent=message;}
 async function load(){
  if(!visible())return;
  if(loading){pending=true;return;}
  clear('Checking verified payments…');const seq=generation;loading=true;
  try{
   const response=await fetch('/api/member/payment-history',{credentials:'same-origin',cache:'no-store',redirect:'error'});if(!current(seq))return;
   if(response.status===401){login.hidden=false;status.textContent='Please sign in to view your payment history.';return;}
   if(!response.ok)throw Error('unavailable');
   const data=await response.json();if(!current(seq))return;
   if(data.ok!==true||data.currency!=='ZAR'||!Array.isArray(data.receipts)||data.receipts.length>100)throw Error('invalid');
   const seen=new Set(),rendered=[];
   for(const x of data.receipts){
    if(!x||!['monthly','annual'].includes(x.plan)||!['initial','renewal'].includes(x.kind)||typeof x.reference!=='string'||!x.reference||seen.has(x.reference)||!Number.isSafeInteger(x.amount_minor)||x.amount_minor<=0||typeof x.verified_at!=='string'||!Number.isFinite(Date.parse(x.verified_at)))throw Error('invalid receipt');
    seen.add(x.reference);
    const tr=document.createElement('tr');
    for(const value of [new Date(x.verified_at).toISOString().slice(0,10),x.plan==='monthly'?'Monthly':'Annual',x.kind==='renewal'?'Renewal':'Initial subscription',new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(x.amount_minor/100),x.reference]){
     const td=document.createElement('td');td.textContent=value;tr.append(td);
    }
    rendered.push(tr);
   }
   rows.replaceChildren(...rendered);table.hidden=!rendered.length;
   status.textContent=rendered.length?(data.hasMore?'Showing latest 100 verified payments.':'Your verified payments are shown below.'):'No verified payments are recorded for your account yet.';
  }catch{if(current(seq)){rows.replaceChildren();table.hidden=true;status.textContent='Payment history is temporarily unavailable. Please try again.';}}
  finally{loading=false;if(current(seq))refresh.disabled=false;if(pending){pending=false;void load();}}
 }
 refresh.addEventListener('click',load);
 window.addEventListener('pagehide',()=>clear('Private payment history hidden.'));
 window.addEventListener('pageshow',e=>{if(e.persisted)void load();});
 document.addEventListener('visibilitychange',()=>document.hidden?clear('Private payment history hidden.'):void load());
 window.addEventListener('offline',()=>clear('You are offline. Private payment history is hidden.'));
 window.addEventListener('online',load);load();
})();
