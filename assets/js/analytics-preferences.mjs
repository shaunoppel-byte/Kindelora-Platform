import {createGoogleTransport} from './public-analytics-transport.mjs';
import {createAnalyticsGate} from './public-analytics-runtime.mjs';
export const preferenceKey='kin_public_analytics_preference_v1';
export function readPreference(storage){try{const v=storage.getItem(preferenceKey);return ['granted','denied'].includes(v)?v:'unset';}catch{return 'unset';}}
export function writePreference(storage,value){if(!['granted','denied'].includes(value))return false;try{storage.setItem(preferenceKey,value);return readPreference(storage)===value;}catch{return false;}}
if(typeof document!=='undefined'){
 const root=document.getElementById('analytics-preferences');
 if(root){
 const status=root.querySelector('[role=status]');
 const storage={getItem:k=>window.localStorage.getItem(k),setItem:(k,v)=>window.localStorage.setItem(k,v)};
 let failed=false;
 const readConsent=()=>failed?'denied':readPreference(storage);
 const transport=createGoogleTransport({win:window,doc:document,allowed:()=>readConsent()==='granted'});
 const gate=createAnalyticsGate({location:window.location,readConsent,enabled:false,send:transport.send,stop:transport.stop});
 const render=()=>{gate.refresh();const v=readPreference(storage);status.textContent=v==='granted'?'Optional analytics preference: allow.':v==='denied'?'Optional analytics preference: decline.':'No preference saved. Optional analytics are off.';};
 for(const b of root.querySelectorAll('button[data-preference]'))b.addEventListener('click',()=>{failed=!writePreference(storage,b.dataset.preference);if(!failed)render();else{gate.revoke();status.textContent='Preference could not be saved. Optional analytics remain off.';}});
 window.addEventListener('storage',e=>{if(e.key===preferenceKey||e.key===null)render();});
 window.addEventListener('hashchange',render);
 window.addEventListener('pageshow',render);
 window.addEventListener('pagehide',()=>gate.revoke());
 render();
 }
}
