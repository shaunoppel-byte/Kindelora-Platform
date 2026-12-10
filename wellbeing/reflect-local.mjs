// #1409: relocate existing local storage only. Not a vault, account boundary or encryption.
export function createLocalReflection(storage){
 const key="kindelora-private-reflection-v1";
 const kinds=["intention","gratitude","action"];
 let baseline,ready=false,pending=null;
 const parse=raw=>{
  if(raw===null)return null;
  let v;try{v=JSON.parse(raw)}catch{throw Error("unreadable")}
  if(!v||!kinds.includes(v.kind)||typeof v.text!=="string"||v.text.length>500)throw Error("unreadable");
  return {kind:v.kind,text:v.text};
 };
 const reset=()=>{baseline=undefined;ready=false;pending=null};
 const restore=()=>{reset();const raw=storage.getItem(key);const data=parse(raw);baseline=raw;ready=true;return data};
 const save=(kind,text)=>{
  pending=null;
  if(!kinds.includes(kind)||typeof text!=="string"||!text.trim()||text.length>500)throw Error("invalid");
  const raw=storage.getItem(key);
  if((!ready&&raw!==null)||(ready&&raw!==baseline))throw Error("restore-first");
  const value=JSON.stringify({kind,text:text.trim()});
  storage.setItem(key,value);
  if(storage.getItem(key)!==value)throw Error("not-verified");
  baseline=value;ready=true;return true;
 };
 // Bind deletion to the exact raw value seen before the member confirms.
 // Browser storage is not transactional across tabs; this is a best-effort stale check.
 const prepareDelete=()=>{pending=null;const raw=storage.getItem(key);if(ready&&raw!==baseline)throw Error("restore-first");const token=Object.freeze({});pending={raw,token};return token};
 const cancelDelete=()=>{pending=null};
 const clear=token=>{
  const snapshot=pending;pending=null;
  if(!snapshot||snapshot.token!==token)throw Error("confirmation-required");
  if(storage.getItem(key)!==snapshot.raw)throw Error("restore-first");
  storage.removeItem(key);
  if(storage.getItem(key)!==null)throw Error("not-verified");
  baseline=null;ready=true;return true;
 };
 return Object.freeze({restore,save,prepareDelete,cancelDelete,clear,reset});
}
export function mount(doc,win){
 const el=id=>doc.getElementById(id);
 const kind=el("reflection-kind"),entry=el("reflection-text"),status=el("reflection-status"),restore=el("reflection-restore"),save=el("reflection-save"),clear=el("reflection-clear"),count=el("reflection-count");
 if(!kind||!entry||!status||!restore||!save||!clear||!count)return;
 let journal,dirty=false;
 try{journal=createLocalReflection(win.localStorage)}catch{status.textContent="This browser cannot access local storage.";return;}
 const controls=[kind,entry,restore,save,clear];for(const c of controls)c.disabled=false;
 const updateCount=()=>{count.textContent=entry.value.length+" / 500 characters";};
 const resetView=()=>{entry.value="";kind.value="intention";dirty=false;updateCount();};
 const changed=()=>{dirty=true;updateCount();status.textContent="Unsaved changes."};
 kind.addEventListener("change",changed);entry.addEventListener("input",changed);
 restore.addEventListener("click",()=>{if(dirty&&!win.confirm("Replace your unsaved words with the saved reflection?"))return;try{const data=journal.restore();kind.value=data?.kind||"intention";entry.value=data?.text||"";dirty=false;updateCount();status.textContent=data?"Your saved reflection has been restored from this browser.":"No reflection is saved in this browser.";}catch{status.textContent="Your saved reflection could not be read. It has not been changed.";}});
 save.addEventListener("click",()=>{try{journal.save(kind.value,entry.value);entry.value=entry.value.trim();dirty=false;updateCount();status.textContent="Saved and verified in this browser.";}catch(e){status.textContent=e.message==="restore-first"?"A saved reflection exists or has changed. Restore it before replacing it.":e.message==="invalid"?"Write a reflection of 1–500 characters first.":"Your reflection could not be verified as saved.";}});
 clear.addEventListener("click",()=>{try{const token=journal.prepareDelete();if(!win.confirm("Delete the saved reflection and clear any words on this screen? This cannot be undone.")){journal.cancelDelete();return;}journal.clear(token);resetView();status.textContent="The saved reflection has been deleted from this browser.";}catch(e){status.textContent=e.message==="restore-first"?"The saved reflection has changed. Restore it or reload this page before deleting.":"Deletion could not be verified. Your saved reflection may remain.";}});
 const conceal=()=>{const hadDraft=dirty;resetView();journal.reset();status.textContent=hadDraft?"Unsaved words were cleared when this page was hidden.":"Your reflection is hidden. Restore your saved note if you wish.";};
 win.addEventListener("pagehide",conceal);
 doc.addEventListener("visibilitychange",()=>{if(doc.hidden)conceal();});
 win.addEventListener("storage",e=>{if(e.key==="kindelora-private-reflection-v1"||e.key===null){journal.reset();resetView();status.textContent="The saved reflection may have changed in another tab. Restore it before saving.";}});
 updateCount();
}
if(typeof document!=="undefined")mount(document,window);
