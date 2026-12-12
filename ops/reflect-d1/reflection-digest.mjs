// Deterministic local abridgement; exact selected paragraphs, not AI interpretation.
export function suggestDigest(report){
 if(!report||!['week','month'].includes(report.kind)||!Array.isArray(report.selected)||report.selected.length>20)throw Error('Invalid reflection');
 const seen=new Set(),candidates=[];
 for(const row of report.selected){
  if(!row||typeof row.entry!=='string'||seen.has(row.entry)||typeof row.day!=='string'||typeof row.text!=='string'||row.text.length>20000)throw Error('Invalid selection');
  seen.add(row.entry);
  const paragraphs=row.text.split(/\r?\n[\t ]*\r?\n/).filter(p=>p.trim());
  const first=paragraphs.find(p=>p.length<=400);
  if(first!==undefined)candidates.push({entry:row.entry,day:row.day,text:first});
 }
 // Prefer coverage across different dates; keep entire paragraphs, never cut a sentence.
 const chosen=[],days=new Set();let length=0;
 for(const item of candidates){if(days.has(item.day)||chosen.length===4||length+item.text.length+20>1600)continue;chosen.push(item);days.add(item.day);length+=item.text.length+20;}
 const text=chosen.map(e=>e.day+'\n'+e.text).join('\n\n');
 return {method:'selected_exact_passages',text,passages:chosen,selectedCount:seen.size,representedCount:chosen.length,omittedCount:seen.size-chosen.length,scope:'selected_loaded_entries_only'};
}
