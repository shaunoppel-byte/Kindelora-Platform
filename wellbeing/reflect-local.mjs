// #1409: relocate existing local storage only. Not a vault, account boundary or encryption.
export function createLocalReflection(storage){
 const key="kindelora-private-reflection-v1";
 const kinds=["intention","gratitude","action"];
 let baseline,ready=false;
 const parse=raw=>{
  if(raw===null)return null;
  let v;try{v=JSON.parse(raw)}catch{throw Error("unreadable")}
  if(!v||!kinds.includes(v.kind)||typeof v.text!=="string"||v.text.length>500)throw Error("unreadable");
  return {kind:v.kind,text:v.text};
 };
 const restore=()=>{const raw=storage.getItem(key);const data=parse(raw);baseline=raw;ready=true;return data};
 const save=(kind,text)=>{
  if(!kinds.includes(kind)||typeof text!=="string"||!text.trim()||text.length>500)throw Error("invalid");
  const raw=storage.getItem(key);
  if((!ready&&raw!==null)||(ready&&raw!==baseline))throw Error("restore-first");
  const value=JSON.stringify({kind,text:text.trim()});
  storage.setItem(key,value);
  if(storage.getItem(key)!==value)throw Error("not-verified");
  baseline=value;ready=true;
  return true;
 };
 const clear=()=>{
  storage.removeItem(key);
  if(storage.getItem(key)!==null)throw Error("not-verified");
  baseline=null;ready=true;return true;
 };
 const reset=()=>{baseline=undefined;ready=false};
 return Object.freeze({restore,save,clear,reset});
}

// This editor is deliberately limited to the existing single browser-local note.
function mount(){
 const el=id=>document.getElementById(id);
 const kind=el("reflection-kind"),entry=el("reflection-text"),status=el("reflection-status"),restore=el("reflection-restore"),save=el("reflection-save"),clear=el("reflection-clear");
 if(!kind||!entry||!status||!restore||!save||!clear)return;
 let journal;
 try{journal=createLocalReflection(window.localStorage)}catch{status.textContent="This browser cannot access local storage.";return;}
 const controls=[kind,entry,restore,save,clear];for(const c of controls)c.disabled=false;
 restore.addEventListener("click",()=>{try{const data=journal.restore();kind.value=data?.kind||"intention";entry.value=data?.text||"";status.textContent=data?"Your saved reflection has been restored from this browser.":"No reflection is saved in this browser.";}catch{status.textContent="Your saved reflection could not be read. It has not been changed.";}});
 save.addEventListener("click",()=>{try{journal.save(kind.value,entry.value);status.textContent="Saved and verified in this browser.";}catch(e){status.textContent=e.message==="restore-first"?"A saved reflection exists or has changed. Restore it before replacing it.":e.message==="invalid"?"Write a reflection of 1–500 characters first.":"Your reflection could not be verified as saved.";}});
 clear.addEventListener("click",()=>{if(!window.confirm("Delete the saved reflection from this browser? This cannot be undone."))return;try{journal.clear();kind.value="intention";entry.value="";status.textContent="The saved reflection has been deleted from this browser.";}catch{status.textContent="Deletion could not be verified. Your saved reflection may remain.";}});
 const conceal=()=>{entry.value="";kind.value="intention";status.textContent="";journal.reset();};
 window.addEventListener("pagehide",conceal);
 document.addEventListener("visibilitychange",()=>{if(document.hidden)conceal();});
 window.addEventListener("storage",e=>{if(e.key==="kindelora-private-reflection-v1"||e.key===null){journal.reset();entry.value="";kind.value="intention";status.textContent="The saved reflection may have changed in another tab. Restore it before saving.";}});
}
if(typeof document!=="undefined")mount();
