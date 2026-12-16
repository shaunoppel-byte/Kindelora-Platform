// Marketing introduction only. No third-party script, identifier or personal data.
export const preferenceKey='kin-intro-marketing-metrics-consent-v2';
export function readPreference(storage){try{const v=storage.getItem(preferenceKey);return ['granted','denied'].includes(v)?v:'unknown';}catch{return 'unknown';}}
export function writePreference(storage,value){if(!['granted','denied'].includes(value))return false;try{storage.setItem(preferenceKey,value);return storage.getItem(preferenceKey)===value;}catch{return false;}}
export function eligible(location){
 return location?.origin==='https://kindelora.pages.dev'&&['/introducing-kindelora','/introducing-kindelora.html'].includes(location.pathname)&&location.search===''&&location.hash==='';
}
// One anonymous opt-in page-view attempt per document, no replay on retry/BFCache.
export function createMarketingMetrics({location,readConsent,send,online=()=>true}){
 let attempted=false,controller=null;
 function revoke(){controller?.abort();controller=null;}
 return {async refresh(){
  if(readConsent()!=='granted'||!eligible(location)||!online()){revoke();return false;}
  if(attempted)return false;
  attempted=true;const current=new AbortController();controller=current;
  try{return (await send(current.signal))===true&&!current.signal.aborted;}
  catch{return false;}
  finally{if(controller===current)controller=null;}
 },revoke};
}
if(typeof document!=='undefined'){
 const root=document.getElementById('intro-analytics-preferences');
 if(root){
 let storage;try{storage=window.localStorage;}catch{}
 let failed=false;
 const status=root.querySelector('[role="status"]');
 const consent=()=>failed?'denied':readPreference(storage);
 const metrics=createMarketingMetrics({location:window.location,readConsent:consent,online:()=>navigator.onLine!==false,
  send:async signal=>{
   const r=await fetch('/api/public/marketing-pageview',{method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',headers:{'X-KIN-Marketing-Consent':'v2'},signal});
   return r.status===204;
  }});
 const render=()=>{
  const v=consent();
  status.textContent=v==='granted'?'Optional anonymous page-view measurement allowed.':v==='denied'?'Optional page-view measurement declined.':'Optional page-view measurement is off until you allow it.';
  void metrics.refresh();
 };
 for(const button of root.querySelectorAll('button[data-preference]'))button.addEventListener('click',()=>{
  const value=button.dataset.preference;
  if(value==='denied')metrics.revoke();
  failed=!writePreference(storage,value);
  if(!failed)render();else{metrics.revoke();status.textContent='Preference could not be saved. Optional measurement will not start.';}
 });
 window.addEventListener('storage',e=>{if(e.key===preferenceKey||e.key===null)render();});
 window.addEventListener('hashchange',render);
 window.addEventListener('pagehide',()=>metrics.revoke());
 window.addEventListener('pageshow',render);
 window.addEventListener('offline',()=>metrics.revoke());
 render();
 }
}
