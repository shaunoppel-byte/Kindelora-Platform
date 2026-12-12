// Local-only date metadata and selected-entry weekly review. No external service.
export const datedId=id=>typeof id==='string'&&id.startsWith('d2_');
export function validDay(day){return typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+'T00:00:00Z'))&&new Date(day+'T00:00:00Z').toISOString().slice(0,10)===day;}
export function encodeDated(day,text){if(!validDay(day)||typeof text!=='string')throw Error('Invalid dated entry');const value=JSON.stringify({day,text});if(value.length>20000)throw Error('Dated entry too long');return value;}
export function decodeEntry(entry,text){if(!datedId(entry))return {entry,day:null,text};let value;try{value=JSON.parse(text);}catch{throw Error('Invalid dated entry');}if(!value||Object.keys(value).sort().join(',')!=='day,text'||encodeDated(value.day,value.text)!==text)throw Error('Invalid dated entry');return {entry,day:value.day,text:value.text};}
export function buildWeek(entries,monday,selected=[]){
 if(!Array.isArray(entries)||entries.length>50||!validDay(monday)||new Date(monday+'T00:00:00Z').getUTCDay()!==1||!Array.isArray(selected)||new Set(selected).size!==selected.length)throw Error('Invalid review');
 const end=new Date(Date.parse(monday+'T00:00:00Z')+6*86400000).toISOString().slice(0,10),seen=new Set();
 const inWeek=[];for(const e of entries){if(!e||typeof e.entry!=='string'||seen.has(e.entry)||typeof e.text!=='string'||(e.day!==null&&!validDay(e.day)))throw Error('Invalid entry');seen.add(e.entry);if(e.day!==null&&e.day>=monday&&e.day<=end)inWeek.push(e);}
 inWeek.sort((a,b)=>a.day.localeCompare(b.day)||a.entry.localeCompare(b.entry));
 if(selected.some(id=>!inWeek.some(e=>e.entry===id)))throw Error('Selection outside review');
 return {start:monday,end,scope:'loaded_entries_only',entryCount:inWeek.length,daysWritten:new Set(inWeek.map(e=>e.day)).size,undatedCount:entries.filter(e=>e.day===null).length,selected:inWeek.filter(e=>selected.includes(e.entry)).map(e=>({entry:e.entry,day:e.day,text:e.text}))};
}
