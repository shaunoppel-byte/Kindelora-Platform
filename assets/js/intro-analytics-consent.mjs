export const preferenceKey='kin-intro-analytics-preference-v1';
export function readPreference(storage){try{const v=storage.getItem(preferenceKey);return ['granted','denied'].includes(v)?v:'unknown';}catch{return 'unknown';}}
export function writePreference(storage,value){if(!['granted','denied'].includes(value))return false;try{storage.setItem(preferenceKey,value);return storage.getItem(preferenceKey)===value;}catch{return false;}}
if(typeof document!=='undefined'){
 const root=document.getElementById('intro-analytics-preferences');
 if(root){
 let storage;try{storage=window.localStorage;}catch{}
 const status=root.querySelector('[role="status"]');
 const render=()=>{const v=readPreference(storage);status.textContent=(v==='granted'?'Preference: allow optional analytics.':v==='denied'?'Preference: do not allow optional analytics.':'No preference saved.')+' Analytics collection is currently off.';};
 for(const button of root.querySelectorAll('button[data-preference]'))button.addEventListener('click',()=>{if(writePreference(storage,button.dataset.preference))render();else status.textContent='Preference could not be saved. Analytics collection remains off.';});
 render();
 }
}
