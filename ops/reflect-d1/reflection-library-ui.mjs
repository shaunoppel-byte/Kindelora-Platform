// Development-only view. Host must supply authoritative lock and account lifecycle.
export function mountReflectionLibrary(root,{library,audio,session,isUnlocked,subscribeLock}){
 if(!root||typeof subscribeLock!=='function'||typeof isUnlocked!=='function'||typeof session?.onInvalidate!=='function')throw Error('Library unavailable');
 const doc=root.ownerDocument,win=doc.defaultView,$=id=>root.querySelector('[data-library="'+id+'"]');
 const required=['body','status','list','refresh','next','selected','text','play','pause','speed','deleteConsent','remove','saveConsent','save'];
 if(required.some(id=>!$(id)))throw Error('Incomplete library view');
 let locked=false,busy=false,epoch=0,saveRevision=null,saveAttempted=false,loaded=false;
 function valid(){try{return !locked&&isUnlocked()===true&&library.state().locked===false;}catch{return false;}}
 function clear(){ $('list').replaceChildren();$('text').textContent='';$('selected').hidden=true;$('deleteConsent').checked=false;$('saveConsent').checked=false; }
 function lock(){if(locked)return;locked=true;epoch++;saveRevision=null;try{library.lock();}catch{}try{audio?.lock();}catch{}finally{clear();$('body').hidden=true;$('status').textContent='Reflection library locked. Reopen your private journal to continue.';}}
 function render(){
  if(!valid()){lock();return;}
  const s=library.state(),canSave=!busy&&!saveAttempted&&saveRevision!==null&&saveRevision===session.revision();
  $('refresh').disabled=busy;$('next').disabled=busy||!loaded||!s.hasMore;$('save').disabled=!canSave||!$('saveConsent').checked;$('saveConsent').disabled=!canSave;
  const selection=s.selected!==null;$('selected').hidden=!selection;$('text').textContent=selection?s.text:'';
  for(const id of ['play','pause','speed','deleteConsent'])$(id).disabled=busy||!selection;
  $('remove').disabled=busy||!selection||!$('deleteConsent').checked;
  const list=$('list'),old=doc.activeElement?.dataset?.record;list.replaceChildren();
  if(!s.ids.length){const p=doc.createElement('p');p.textContent=loaded?'No saved recordings yet.':'Open your library to see saved recordings.';list.append(p);}
  s.ids.forEach((id,i)=>{const button=doc.createElement('button');button.type='button';button.dataset.record=id;button.textContent='Recording '+(i+1);button.setAttribute('aria-pressed',String(id===s.selected));button.disabled=busy;button.onclick=()=>perform(async()=>{ $('deleteConsent').checked=false;await library.open(id);return 'Recording opened. Play when you are ready.'; });list.append(button);if(id===old&&!busy)button.focus();});
 }
 async function perform(fn){
  if(!valid()){lock();return;}if(busy)return;
  busy=true;const g=epoch;render();
  try{const message=await fn();if(g===epoch&&valid())$('status').textContent=message;}
  catch{if(g===epoch&&valid())$('status').textContent='Action unavailable. Refresh the library before trying again.';}
  finally{busy=false;if(!valid())lock();else render();}
 }
 function invalidate(){if(locked)return;epoch++;saveRevision=null;saveAttempted=false;$('saveConsent').checked=false;$('status').textContent='';render();}
 const offSession=session.onInvalidate(invalidate),offLock=subscribeLock(lock);
 const onHide=()=>{if(doc.hidden)lock();};win.addEventListener('pagehide',lock);doc.addEventListener('visibilitychange',onHide);
 $('refresh').onclick=()=>perform(async()=>{loaded=false;$('deleteConsent').checked=false;await library.refresh();loaded=true;return 'Library refreshed.';});
 $('next').onclick=()=>perform(async()=>{await library.next();return 'More recordings loaded.';});
 $('play').onclick=()=>perform(async()=>{try{audio?.pause();}catch{}await library.play();return 'Playing recording.';});
 $('pause').onclick=()=>perform(async()=>{library.pause();return 'Recording paused.';});
 $('speed').onchange=()=>perform(async()=>{library.rate(Number($('speed').value));return 'Playback speed updated.';});
 $('deleteConsent').onchange=render;$('saveConsent').onchange=render;
 $('remove').onclick=()=>perform(async()=>{const id=library.state().selected;if(!id||!$('deleteConsent').checked)throw Error('Consent required');$('deleteConsent').checked=false;await library.remove(id,true);return 'Recording deleted.';});
 $('save').onclick=()=>perform(async()=>{
  if(saveRevision===null||saveRevision!==session.revision()||saveAttempted||!$('saveConsent').checked||!audio)throw Error('Consent required');
  saveAttempted=true;$('saveConsent').checked=false;const g=epoch,id=win.crypto.randomUUID();render();
  try{await audio.saveToVault(id,true);}catch{if(g===epoch&&valid())return 'Save not confirmed. Refresh your library to check before creating another recording.';return '';}
  if(g!==epoch||!valid())return '';
  try{await library.refresh();loaded=true;return 'Recording saved to your private library.';}catch{return 'Recording saved. Refresh the library to see it.';}
 });
 render();
 return Object.freeze({recordingReady(){if(!valid()){lock();return;}if(saveRevision===session.revision())return;saveRevision=session.revision();saveAttempted=false;$('saveConsent').checked=false;render();},lock,close(){lock();offSession?.();offLock?.();win.removeEventListener('pagehide',lock);doc.removeEventListener('visibilitychange',onHide);}});
}
