// Local presentation model. Caller must clear DOM on lock and identity changes.
import {validDay,buildWeek} from './timeline.mjs';
import {summarizePeriod} from './period-summary.mjs';
const monthOK=m=>typeof m==='string'&&/^\d{4}-\d{2}$/.test(m)&&validDay(m+'-01');
export function calendar(entries,month){
 if(!monthOK(month))throw Error('Invalid month');
 const first=new Date(month+'-01T00:00:00Z'),offset=(first.getUTCDay()+6)%7;
 const days=[];for(let i=1;i<=31;i++){const day=month+'-'+String(i).padStart(2,'0');if(!validDay(day))break;days.push({day,count:entries.filter(e=>e.day===day).length});}
 return {offset,days};
}
export function createJournalReview({client,account,active}){
 let rows=[],cursor='',exhausted=false,busy=false,generation=0,selected=new Set(),monday=null;
 function clear(){generation++;rows=[];cursor='';exhausted=false;selected.clear();monday=null;}
 function lock(){clear();client.lock();}
 function check(g=generation){if(g!==generation||active()!==account||client.state().locked){clear();throw Error('Journal locked');}}
 function coverage(){return {loaded:rows.length,endReached:exhausted,limited:rows.length===50&&!exhausted,scope:'loaded_entries_only'};}
 return Object.freeze({lock,
  async load(){check();if(busy||exhausted||rows.length===50)throw Error('Page unavailable');busy=true;const g=generation;try{const page=await client.list(cursor,Math.min(10,50-rows.length));check(g);if(!Array.isArray(page.entries)||page.entries.length>10||page.entries.some((e,i)=>typeof e.entry!=='string'||e.entry<=(i?page.entries[i-1].entry:cursor)||typeof e.text!=='string'||(e.day!==null&&!validDay(e.day)))||!(page.nextCursor===null||page.entries.length&&page.nextCursor===page.entries.at(-1).entry))throw Error('Invalid page');rows.push(...page.entries.map(e=>({...e})));cursor=page.nextCursor??'';exhausted=page.nextCursor===null;return coverage();}finally{busy=false;}},
  calendar(month){check();return { ...calendar(rows,month),coverage:coverage()};},
  day(value){check();if(value!==null&&!validDay(value))throw Error('Invalid day');return rows.filter(e=>e.day===value).map(e=>({...e}));},
  week(value){check();const report=buildWeek(rows,value);if(monday!==value){monday=value;selected.clear();}return {...report,candidates:rows.filter(e=>e.day!==null&&e.day>=report.start&&e.day<=report.end).sort((a,b)=>a.day.localeCompare(b.day)||a.entry.localeCompare(b.entry)).map(e=>({entry:e.entry,day:e.day})),coverage:coverage()};},
  select(entry,include){check();if(!monday||typeof include!=='boolean')throw Error('Selection unavailable');const next=new Set(selected);include?next.add(entry):next.delete(entry);buildWeek(rows,monday,[...next]);selected=next;},
  period(kind,start,ids=[]){check();const report=summarizePeriod(rows,{kind,start,selected:ids});const candidates=rows.filter(e=>e.day!==null&&e.day>=report.start&&e.day<=report.end).sort((a,b)=>a.day.localeCompare(b.day)||a.entry.localeCompare(b.entry));return {...report,candidates:candidates.map(({entry,day})=>({entry,day})),selected:candidates.filter(e=>ids.includes(e.entry)).map(e=>({...e})),coverage:coverage()};},
  report(){check();if(!monday)throw Error('Choose a week');return {...buildWeek(rows,monday,[...selected]),coverage:coverage()};}
 });
}
