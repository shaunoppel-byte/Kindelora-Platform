// Local handoff controls. A host must supply a verified local speech engine; no remote fallback.
import {handoffBrowserDownload} from './period-audio-browser.mjs';
export function handoffPrintCopy(html,doc=document){
 if(typeof html!=='string'||!html.startsWith('<!doctype html>'))throw Error('Print unavailable');
 const url=URL.createObjectURL(new Blob([html],{type:'text/html'})),a=doc.createElement('a');a.href=url;a.download='reflect-print-ready.html';a.hidden=true;doc.body.append(a);let timer;
 const cleanup=()=>{clearTimeout(timer);a.remove();URL.revokeObjectURL(url);};
 try{a.click();timer=setTimeout(cleanup,1000);return cleanup;}catch(e){cleanup();throw e;}
}
export function mountPeriodExports(root,{session,audio,isUnlocked,onRecordingReady}){
 const doc=root.ownerDocument,$=id=>root.querySelector('#'+id);let approved=false,printed=false,ready=false,busy=false,epoch=0,cleanup=null,printCleanup=null;
 function controls(){const enabled=approved&&isUnlocked()===true&&!busy;$('exportPrint').disabled=!enabled||printed;$('generateAudio').disabled=!enabled||!audio||ready;for(const id of ['playAudio','pauseAudio','speedAudio','exportAudio'])$(id).disabled=!enabled||!ready;}
 function invalidate(){epoch++;approved=false;printed=false;ready=false;cleanup?.();cleanup=null;printCleanup?.();printCleanup=null;audio?.lock();$('exportConsent').checked=false;$('audioConsent').checked=false;$('exportStatus').textContent='';controls();}
 const off=session.onInvalidate(invalidate);
 function guard(){if(!approved||isUnlocked()!==true||busy)throw Error('Review required');}
 function action(fn){return async()=>{const g=epoch;try{guard();await fn();}catch{if(g===epoch)$('exportStatus').textContent=isUnlocked()===true?'Action unavailable. Review again or retry.':'';}finally{controls();}};}
 $('exportPrint').onclick=action(()=>{if(!$('exportConsent').checked)throw Error('Consent required');const html=session.handoffPrint(true);printed=true;printCleanup=handoffPrintCopy(html,doc);$('exportConsent').checked=false;$('exportStatus').textContent='Print-ready copy requested. Save as PDF using your device print options.';$('exportPrint').disabled=true;});
 $('generateAudio').onclick=action(async()=>{if(!$('audioConsent').checked)throw Error('Consent required');const g=epoch;busy=true;controls();try{await audio.generate(true);if(g!==epoch||isUnlocked()!==true)return;ready=true;$('exportStatus').textContent='Recording ready.';onRecordingReady?.();}finally{busy=false;}});
 $('playAudio').onclick=action(()=>audio.play());$('pauseAudio').onclick=action(()=>audio.pause());$('speedAudio').onchange=action(()=>audio.rate(Number($('speedAudio').value)));
 $('exportAudio').onclick=action(()=>{if(!$('exportConsent').checked)throw Error('Consent required');cleanup?.();cleanup=handoffBrowserDownload(audio.download(true),doc);$('exportConsent').checked=false;$('exportStatus').textContent='Audio copy requested.';});
 controls();return {approve(){if(isUnlocked()!==true)throw Error('Locked');approved=true;controls();},close(){invalidate();off();}};
}
