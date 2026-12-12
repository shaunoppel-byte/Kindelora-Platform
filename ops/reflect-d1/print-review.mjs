// Isolated local print-document candidate. No actual PDF, share, download or network operation.
export function createPrintReview({getSelection,isUnlocked}){
 const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
 const esc=x=>x.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let draft=null,approved=false;
 function clear(){draft=null;approved=false;}
 function source(){
  if(isUnlocked()!==true)throw Error('Journal locked');
  const r=getSelection();
  if(!r||!['week','month','story'].includes(r.kind)||!Array.isArray(r.selected)||r.selected.length<1||r.selected.length>20)throw Error('Choose entries');
  const seen=new Set();
  const selected=r.selected.map(e=>{
   if(!e||typeof e.entry!=='string'||seen.has(e.entry)||(e.day!==null&&!day(e.day))||typeof e.text!=='string'||!e.text.trim()||e.text.length>20000)throw Error('Invalid entry');
   seen.add(e.entry);return {entry:e.entry,day:e.day,text:e.text};
  });
  if(selected.reduce((n,e)=>n+e.text.length,0)>100000)throw Error('Selection too large');
  let period=null;
  if(r.kind!=='story'){
   if(!day(r.start)||!day(r.end)||selected.some(e=>e.day===null||e.day<r.start||e.day>r.end))throw Error('Invalid period');
   const last=new Date(r.start+'T00:00:00Z');
   if(r.kind==='week'){if(last.getUTCDay()!==1)throw Error('Invalid week');last.setUTCDate(last.getUTCDate()+6);}
   else{if(last.getUTCDate()!==1)throw Error('Invalid month');last.setUTCMonth(last.getUTCMonth()+1,0);}
   if(last.toISOString().slice(0,10)!==r.end)throw Error('Invalid period');
   period={start:r.start,end:r.end};
  }
  return {kind:r.kind,period,selected};
 }
 function current(){
  try{const s=source();if(!draft||JSON.stringify(s)!==draft.source)throw Error('Selection changed; review again');return draft;}
  catch(e){clear();throw e;}
 }
 function review({title,note=''}={}){
  clear();const s=source();
  if(typeof title!=='string'||!title.trim()||title.length>120||typeof note!=='string'||note.length>2000)throw Error('Invalid report details');
  draft={source:JSON.stringify(s),data:{kind:s.kind,period:s.period,title,note,entries:s.selected.map(({day,text})=>({day,text}))}};
  return JSON.parse(JSON.stringify(draft.data));
 }
 function approve(confirmed){const d=current();approved=confirmed===true;if(!approved)throw Error('Explicit approval required');return d.data.entries.length;}
 function print(confirmed){
  const d=current();if(!approved||confirmed!==true)throw Error('Explicit export confirmation required');
  const x=d.data;
  const heading=x.kind==='week'?'MY WEEK IN REFLECTION':x.kind==='month'?'MY MONTH IN REFLECTION':'MY LIFE STORY';
  const content=x.entries.map((e,i)=>'<section><p class="kicker">MOMENT '+(i+1)+' · '+esc(e.day??'Undated')+'</p><p class="words">'+esc(e.text)+'</p></section>').join('');
  const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;; base-uri &#39;none&#39;; form-action &#39;none&#39;"><title>'+esc(x.title)+'</title><style>@page{size:A4;margin:20mm}*{box-sizing:border-box}body{margin:0 auto;max-width:760px;padding:24px;color:#18382d;background:#fffdf6;font:12pt/1.65 Georgia,serif}header{border-top:5px solid #b49a60;padding:32px 0;border-bottom:1px solid #b49a60}h1{font-size:30pt;line-height:1.15;overflow-wrap:anywhere}.kicker{font:700 10pt/1.4 system-ui,sans-serif;letter-spacing:.08em;color:#45604e}.words{white-space:pre-wrap;overflow-wrap:anywhere}section{margin:28px 0;border-bottom:1px solid #d5c9ad}section .kicker{break-after:avoid}footer{font:10pt/1.5 system-ui,sans-serif;color:#45604e}@media print{body{padding:0;background:#fff}header{break-after:avoid}}</style></head><body><header><p class="kicker">KINDELORA · REFLECT · '+heading+'</p><h1>'+esc(x.title)+'</h1>'+(x.period?'<p>'+esc(x.period.start)+' — '+esc(x.period.end)+'</p>':'')+'<p>Selected personal moments · '+x.entries.length+' entries</p>'+(x.note?'<p class="words">'+esc(x.note)+'</p>':'')+'</header>'+content+'<footer>Created from selected journal entries only. This copy is outside the private journal vault. Store and share it with care.</footer></body></html>';
  clear();return html;
 }
 return Object.freeze({review,approve,print,lock:clear});
}
