import {catalogue} from './catalogue.mjs';
import {scripts} from './seren-scripts.mjs';
import {breatheDrafts} from './breathe-editorial.mjs';
import {sleepDrafts} from './sleep-editorial.mjs';
import {resetDrafts} from './reset-editorial.mjs';
import {createNarrationTimeline} from './narration-timeline.mjs';
const all={...scripts,...breatheDrafts,...sleepDrafts,...resetDrafts};
export const draftLibrary=Object.freeze(catalogue.map(entry=>{
 const script=all[entry.id];
 if(!script||script.duration!==entry.minutes*60)throw new Error('Missing or mismatched script: '+entry.id);
 createNarrationTimeline(script);
 return Object.freeze({...entry,script:Object.freeze({...script,cues:Object.freeze(script.cues.map(c=>Object.freeze([...c])))})});
}));
export function previewSessions(product){return draftLibrary.filter(s=>s.product===product);}
export function previewSession(id){return draftLibrary.find(s=>s.id===id)??null;}
