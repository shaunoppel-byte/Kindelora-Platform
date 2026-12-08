import {categoryOf,validSessionId} from './catalogue-policy.mjs';
export const journeyThemes=Object.freeze({
 calm:Object.freeze(['breathe','reset','daily-calm','meditate']),
 rest:Object.freeze(['sleep','soundscapes']),
 encouragement:Object.freeze(['daily-calm','reset','meditate'])
});
export function buildJourney(catalogue,{theme='calm',days=7,minutes=0}={}){
 if(!Object.hasOwn(journeyThemes,theme)||![7,14,30].includes(days)||![0,5,10,20].includes(minutes)||!Array.isArray(catalogue))return [];
 const categories=journeyThemes[theme],seen=new Set();
 const unique=catalogue.filter(s=>validSessionId(s?.id)&&typeof s.title==='string'&&s.title.trim()&&Number.isInteger(s.duration)&&s.duration>0&&(!minutes||s.duration<=minutes*60)&&categories.includes(categoryOf(s.id))).filter(s=>{if(seen.has(s.id))return false;seen.add(s.id);return true;});
 const groups=categories.map(c=>unique.filter(s=>categoryOf(s.id)===c).sort((a,b)=>a.duration-b.duration||a.id.localeCompare(b.id)));
 const ordered=[];while(groups.some(g=>g.length)){for(const group of groups){if(group.length)ordered.push(group.shift());}}
 if(!ordered.length)return [];
 return Array.from({length:days},(_,i)=>({day:i+1,session:ordered[i%ordered.length],repeat:i>=ordered.length}));
}
