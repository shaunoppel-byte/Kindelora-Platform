// Local extractive review: no generated interpretation or external processing.
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
export function summarizePeriod(entries,{kind,start,selected=[]}={}){
 if(!Array.isArray(entries)||entries.length>50||!day(start)||!['week','month'].includes(kind)||!Array.isArray(selected)||selected.length>20||new Set(selected).size!==selected.length)throw Error('Invalid period');
 const d=new Date(start+'T00:00:00Z');
 if(kind==='week'&&d.getUTCDay()!==1||kind==='month'&&d.getUTCDate()!==1)throw Error('Invalid start');
 if(kind==='week')d.setUTCDate(d.getUTCDate()+6);else d.setUTCMonth(d.getUTCMonth()+1,0);
 const end=d.toISOString().slice(0,10);if(!day(end))throw Error('Invalid end');
 const seen=new Set(),rows=[];let undated=0;
 for(const e of entries){if(!e||typeof e.entry!=='string'||seen.has(e.entry)||typeof e.text!=='string'||!e.text.trim()||e.text.length>20000||(e.day!==null&&!day(e.day)))throw Error('Invalid entry');seen.add(e.entry);if(e.day===null)undated++;else if(e.day>=start&&e.day<=end)rows.push(e);}
 rows.sort((a,b)=>a.day.localeCompare(b.day)||a.entry.localeCompare(b.entry));
 if(selected.some(id=>!rows.some(e=>e.entry===id)))throw Error('Invalid selection');
 const moments=rows.filter(e=>selected.includes(e.entry)).map(e=>({day:e.day,text:e.text}));
 const daysWritten=new Set(rows.map(e=>e.day)).size;
 const heading=kind==='week'?'My Week in Reflection':'My Month in Reflection';
 const narration=[heading+'.',`From ${start} to ${end}.`,`In the entries loaded for this review, you wrote ${rows.length} ${rows.length===1?'entry':'entries'} across ${daysWritten} ${daysWritten===1?'day':'days'}.`,...moments.map(e=>`${e.day}. ${e.text}`)].join('\n\n');
 if(narration.length>20000)throw Error('Review too long');
 return {kind,start,end,scope:'loaded_entries_only',entryCount:rows.length,daysWritten,undatedCount:undated,moments,narration};
}
// Approval is bound to the exact narration. Caller must clear view and revalidate identity on lifecycle events.
export function createNarrationReview({getReport,isUnlocked}){
 let text=null,approved=false;
 function lock(){text=null;approved=false;}
 function current(){try{if(isUnlocked()!==true||text===null||getReport()?.narration!==text)throw Error('Review required');return text;}catch(e){lock();throw e;}}
 return Object.freeze({lock,review(){lock();if(isUnlocked()!==true)throw Error('Journal locked');const value=getReport()?.narration;if(typeof value!=='string'||!value.trim()||value.length>20000)throw Error('Narration unavailable');text=value;return text;},approve(confirmed){current();approved=confirmed===true;if(!approved)throw Error('Approval required');},handoff(confirmed){const value=current();if(!approved||confirmed!==true)throw Error('Confirmation required');lock();return value;}});
}
