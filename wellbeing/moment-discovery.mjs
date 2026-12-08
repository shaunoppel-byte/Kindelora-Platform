import {categoryOf,categories,validSessionId} from './catalogue-policy.mjs';
export const purposes=Object.freeze({calm:['breathe','reset','daily-calm'],rest:['sleep','soundscapes'],focus:['meditate','breathe'],encouragement:['daily-calm','reset']});
export function findMoments(catalogue,{query='',category='',purpose='',minutes=0}={}){
 const words=String(query).trim().toLowerCase().slice(0,100).split(/\s+/).filter(Boolean);
 const selected=Object.hasOwn(categories,category)?category:'';
 const intent=Object.hasOwn(purposes,purpose)?purposes[purpose]:null;
 const max=[3,5,10,20,30].includes(Number(minutes))?Number(minutes)*60:Infinity;
 return catalogue.filter(s=>validSessionId(s?.id)&&typeof s.title==='string'&&Number.isInteger(s.duration)&&s.duration>0&&s.duration<=max)
 .filter(s=>{const c=categoryOf(s.id);const hay=(s.title+' '+categories[c]).toLowerCase();return (!selected||selected===c)&&(!intent||intent.includes(c))&&words.every(w=>hay.includes(w));});
}
