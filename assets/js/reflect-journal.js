'use strict';
(()=>{
 const by=id=>document.getElementById(id);
 const status=by('journal-status'),setup=by('setup-panel'),unlock=by('unlock-panel'),journal=by('journal-panel');
 const input=by('recovery-input'),entries=by('entries'),form=by('entry-form');
 let key=null,cache=[],readOnly=false,locked=true,epoch=0,pendingCode='';
 const confirm=by('confirm-vault'),ack=by('backup-ack'),create=by('create-vault');
 let saving=false,uncertain=null,changes=0;
 form.addEventListener('input',()=>{changes++;});
 const matches=(row,payload)=>row?.entryId===payload.entryId&&row.revision===payload.revision&&
  row.iv===payload.iv&&row.ciphertext===payload.ciphertext;
 const savedMessage=stamp=>changes===stamp?'Private reflection saved.':'Earlier version saved. Save again to keep your newer changes.';
 const retry=by('retry-access');
 const offline=()=>window.navigator?.onLine===false;
 let disconnected=false;
 const current=version=>version===epoch&&!document.hidden&&!offline();
 function clearSetup(){
  pendingCode='';
  by('recovery-code').textContent='';
  by('recovery').hidden=true;
  ack.checked=false;
  confirm.disabled=true;
  create.disabled=false;
 }
 const hexBytes=v=>Uint8Array.from(v.match(/.{2}/g).map(x=>parseInt(x,16)));
 const bytesHex=b=>Array.from(b,b=>b.toString(16).padStart(2,'0')).join('');
 const randomHex=n=>bytesHex(crypto.getRandomValues(new Uint8Array(n)));
 const enc=new TextEncoder(),dec=new TextDecoder();
 async function derive(code,salt){
  const base=await crypto.subtle.importKey('raw',enc.encode(code),{name:'PBKDF2'},false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:hexBytes(salt),iterations:250000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['wrapKey','unwrapKey']);
 }
 async function fetchJSON(url,options={}){
  const r=await fetch(url,{...options,mode:'same-origin',credentials:'same-origin',redirect:'error',
   cache:'no-store',referrer:'',referrerPolicy:'same-origin',headers:{accept:'application/json',...options.headers}});
  if(r.status===401||r.status===403){
   if(!locked)lock('Access has changed. Sign in again to open your journal.');
   throw Error('sign_in');
  }
  const data=await r.json();
  if(!r.ok)throw Error(data.error||'unavailable');
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('invalid_response');
  return data;
 }
 async function readPrivate(target){
  const data=await fetchJSON('/api/reflect/read',{method:'POST',headers:{'x-reflect-read':target}});
  if(target==='vault'?typeof data.available!=='boolean':!Array.isArray(data.entries))throw Error('invalid_read');
  return data;
 }
 function setOwnerMode(value){
  readOnly=value===true;
  form.hidden=!key||readOnly;
  by('owner-notice').hidden=!readOnly;
 }
 function lock(message='Journal locked.'){
  epoch++;
  saving=false;uncertain=null;
  clearSetup();
  input.value='';
  form.reset();
  delete form.dataset.entryId;
  delete form.dataset.revision;
  key=null;cache=[];locked=true;setOwnerMode(false);entries.replaceChildren();journal.hidden=true;unlock.hidden=false;setup.hidden=true;status.textContent=message;
 }
 async function decryptEntry(record){
  if(!key)return null;
  const aad=enc.encode('reflect-entry:'+record.entryId+':'+record.revision);
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:hexBytes(record.iv),additionalData:aad,tagLength:128},key,hexBytes(record.ciphertext));
  const data=JSON.parse(dec.decode(bytes));if(!data||typeof data.text!=='string'||data.text.length>20000||typeof data.title!=='string'||typeof data.date!=='string'||!/^(free|gratitude|small-victory|memory|future|weekly|monthly)$/.test(data.kind))throw Error('invalid_entry');
  return {...data,entryId:record.entryId,revision:record.revision,createdAt:record.createdAt,updatedAt:record.updatedAt};
 }
 async function loadEntries(){
  const version=epoch;
  const data=await readPrivate('entries');
  const rows=[];
  for(const record of data.entries){
   if(!current(version)||locked)return;
   rows.push(await decryptEntry(record));
  }
  if(!current(version)||locked)return;
  if(data.readOnly===true)setOwnerMode(true);
  cache=rows.filter(Boolean);renderEntries();
  return true;
 }
 function renderEntries(){
  entries.replaceChildren();
  if(!cache.length){const p=document.createElement('p');p.textContent='No private reflections saved yet.';entries.append(p);return;}
  for(const item of cache){
   const article=document.createElement('article');article.className='entry';
   const time=document.createElement('time');time.dateTime=item.date;time.textContent=item.date;
   const h=document.createElement('h3');h.textContent=item.title||'Private reflection';
   const p=document.createElement('p');p.textContent=item.text;
   const open=document.createElement('button');open.type='button';open.textContent='Edit';open.addEventListener('click',()=>{if(saving||locked||uncertain)return;by('entry-date').value=item.date;by('entry-kind').value=item.kind;by('entry-title').value=item.title;by('entry-text').value=item.text;form.dataset.entryId=item.entryId;form.dataset.revision=String(item.revision);window.scrollTo({top:0,behavior:'smooth'})});
   const remove=document.createElement('button');remove.type='button';remove.textContent='Delete';remove.addEventListener('click',async()=>{
    if(saving||locked||uncertain||!window.confirm('Delete this private reflection?'))return;
    const version=epoch;
    saving=true;
    let deleted=false;
    try{
     const {entryId,revision}=item;
     const result=await fetchJSON('/api/reflect/entries',{method:'DELETE',headers:{'content-type':'application/json'},body:JSON.stringify({entryId,revision})});
     if(!current(version))return;
     if(result.deleted!==true||result.entryId!==entryId||result.revision!==revision)throw Error('unconfirmed');
     deleted=true;
     if(form.dataset.entryId===entryId){
      form.reset();delete form.dataset.entryId;delete form.dataset.revision;
     }
     await loadEntries();
     if(current(version))status.textContent='Private reflection deleted.';
    }catch(error){
     if(current(version))status.textContent=deleted?'Deleted. Reopen the journal to refresh your library.':
      error.message==='revision_conflict'?'This entry changed or was already deleted. Reopen your journal to check.':'Deletion could not be confirmed. Reopen your journal to check.';
    }finally{if(version===epoch)saving=false;}
   });
   article.append(time,h,p);if(!readOnly)article.append(open);article.append(remove);entries.append(article);
  }
 }
 function disconnect(){
  disconnected=true;
  lock('You’re offline. Your journal is locked. Reconnect to check your access again.');
  setup.hidden=unlock.hidden=retry.hidden=true;
 }
 function reconnect(){
  if(!disconnected||offline()||document.hidden)return;
  disconnected=false;
  init();
 }
 async function init(){
  if(offline()){disconnect();return;}
  const version=++epoch;
  retry.hidden=true;
  setup.hidden=unlock.hidden=true;
  status.textContent='Checking verified member access…';
  let free=false;
  try{
   const ent=await fetchJSON('/api/member/entitlement');
   if(!current(version))return;
   if(!ent.authenticated)throw Error('sign_in');
   free=ent.plus===false;
   const vault=await readPrivate('vault');
   if(!current(version))return;
   if(vault.available){
    setup.hidden=true;unlock.hidden=false;
    status.textContent=vault.readOnly?'Enter your recovery code to read, download or delete your existing entries.':'Your vault is private and locked. Enter your recovery code to unlock it.';
   }
   else{unlock.hidden=true;setup.hidden=false;status.textContent='Create a private vault to begin.';}
  }catch(e){if(!current(version))return;retry.hidden=false;status.textContent=free&&e.message==='sign_in'?'Creating a journal requires active PLUS or a trial. Sign in with the account that owns your existing journal.':e.message==='sign_in'?'Sign in to your verified account to open your journal.':'Journal access is temporarily unavailable.';}
 }
 create.addEventListener('click',()=>{
  if(!crypto.subtle||setup.hidden||pendingCode||document.hidden)return;
  pendingCode=randomHex(24);
  create.disabled=true;
  ack.checked=false;
  confirm.disabled=true;
  by('recovery-code').textContent=pendingCode;
  by('recovery').hidden=false;
  status.textContent='Save your code before creating the vault. You will need it to unlock your journal.';
 });
 ack.addEventListener('change',()=>{confirm.disabled=!ack.checked||!pendingCode;});
 by('cancel-setup').addEventListener('click',()=>{
  if(ack.disabled)return;
  clearSetup();
  status.textContent='Setup cancelled. No vault was created.';
 });
 confirm.addEventListener('click',async()=>{
  if(!pendingCode||!ack.checked||ack.disabled||setup.hidden)return;
  const version=++epoch,recovery=pendingCode;
  confirm.disabled=ack.disabled=by('cancel-setup').disabled=true;
  try{
   const salt=randomHex(32),iv=randomHex(12);
   const vaultKey=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
   const wrapKey=await derive(recovery,salt);
   const wrapped=await crypto.subtle.wrapKey('raw',vaultKey,wrapKey,{name:'AES-GCM',iv:hexBytes(iv),tagLength:128});
   if(!current(version))return;
   const result=await fetchJSON('/api/reflect/vault',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({wrappedKey:bytesHex(new Uint8Array(wrapped)),salt,iv,kdfIterations:250000})});
   if(result.available!==true)throw Error('unknown');
   const imported=await crypto.subtle.importKey('raw',await crypto.subtle.exportKey('raw',vaultKey),{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   if(!current(version))return;
   clearSetup();
   key=imported;setOwnerMode(false);
   setup.hidden=unlock.hidden=true;
   journal.hidden=false;
   locked=false;
   status.textContent='Vault created. Your journal is open.';
   await loadEntries();
  }catch(e){
   if(current(version))lock(e.message==='vault_exists'
    ?'A vault already exists. Use the original recovery code.'
    :'Setup could not be confirmed. Keep your code and reload before trying again.');
  }finally{ack.disabled=by('cancel-setup').disabled=false;}
 });
 by('download-recovery').addEventListener('click',()=>{
  if(!pendingCode)return;
  const text=pendingCode;const blob=new Blob(['KINDELORA REFLECT recovery code\n\n'+text+'\n\nKeep this private. KINDELORA cannot recover this code.\n'],{type:'text/plain'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='kindelora-reflect-recovery.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 });
 by('unlock-vault').addEventListener('click',async()=>{
  const code=input.value.trim().toLowerCase();input.value='';if(!/^[a-f0-9]{48}$/.test(code)){status.textContent='Enter the 48-character recovery code.';return;}
  const version=++epoch;
  try{
   const vault=await readPrivate('vault');
   if(!current(version))return;
   if(!vault.available){unlock.hidden=true;setup.hidden=false;status.textContent='No vault was found. You can start setup.';return;}
   const wrapKey=await derive(code,vault.salt),wrapped=hexBytes(vault.wrappedKey);
   const vaultKey=await crypto.subtle.unwrapKey('raw',wrapped,wrapKey,{name:'AES-GCM',iv:hexBytes(vault.iv),tagLength:128},{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   if(!current(version))return;
   key=vaultKey;setOwnerMode(vault.readOnly);locked=false;unlock.hidden=true;journal.hidden=false;input.value='';status.textContent='Journal unlocked.';await loadEntries();
  }catch{if(!current(version))return;lock('The recovery code is invalid or the vault is unavailable.');unlock.hidden=false;}
 });
 by('lock-vault').addEventListener('click',()=>lock());
 by('delete-vault').addEventListener('click',async()=>{
  if(saving||!window.confirm('Delete every private REFLECT entry and recovery envelope? This cannot be undone.'))return;
  const version=++epoch;
  try{
   const result=await fetchJSON('/api/reflect/vault',{method:'DELETE'});
   if(!current(version))return;
   if(!result.deleted)throw Error('unconfirmed');
   lock('Vault and private entries deleted. Reload to check access for a new journal.');
   unlock.hidden=true;
  }catch{if(current(version))status.textContent='The vault could not be deleted. Nothing was assumed deleted.';}
 });
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(saving)return;if(readOnly){status.textContent='Writing requires active PLUS access.';return;}if(!key||locked){status.textContent='Unlock the journal before saving.';return;}
  const version=epoch;
  const text=by('entry-text').value.trim(),title=by('entry-title').value.trim();if(!text){status.textContent='Write a few words before saving.';return;}
  saving=true;
  const submittedAt=changes;
  status.textContent='Saving privately…';
  let confirmed=false;
  try{
   if(uncertain){
    const {payload,stamp}=uncertain;
    const check=await readPrivate('entries');
    if(!current(version))return;
    const row=check.entries.find(r=>r.entryId===payload.entryId);
    if(matches(row,payload)){
     confirmed=true;
     uncertain=null;
     form.dataset.entryId=payload.entryId;
     form.dataset.revision=String(payload.revision);
     await loadEntries();
     if(current(version))status.textContent=savedMessage(stamp);
     return;
    }
    form.dataset.entryId=payload.entryId;
    if(check.readOnly||(row?row.revision!==payload.revision-1:payload.revision!==1)){
     uncertain=null;
     status.textContent='The entry or your access changed. Keep a copy of your draft before reopening the journal.';
     return;
    }
    // Reuse the original ID even if the first request is still in flight.
    uncertain=null;
   }
   const stamp=submittedAt;
   if(changes!==stamp){status.textContent="Your draft changed. Save again to keep your latest changes.";return;}
   const entryId=form.dataset.entryId||'reflect-'+randomHex(16),revision=(Number(form.dataset.revision||0)+1);
   const plaintext=JSON.stringify({title,date:by('entry-date').value||new Date().toISOString().slice(0,10),kind:by('entry-kind').value,text});
   const iv=crypto.getRandomValues(new Uint8Array(12)),aad=enc.encode('reflect-entry:'+entryId+':'+revision);
   const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},key,enc.encode(plaintext)));
   if(!current(version))return;
   const payload={entryId,revision,iv:bytesHex(iv),ciphertext:bytesHex(ciphertext)};
   if(payload.ciphertext.length>60034){
    status.textContent='This entry is too long to save. Shorten it or divide it into two entries.';
    return;
   }
   try{
    uncertain={payload,stamp};
    const result=await fetchJSON('/api/reflect/entries',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
    confirmed=result.saved===true&&result.entryId===entryId&&result.revision===revision;
   }catch(error){
    if(!current(version))return;
    if(error.message==='revision_conflict'){
     uncertain=null;
     status.textContent='This entry changed or was deleted elsewhere. Your changes have not been saved. Keep a copy before reopening the library.';
     return;
    }
   }
   if(!current(version))return;
   if(!confirmed){
    // Read back the exact encrypted revision. Never repeat an uncertain write.
    const check=await readPrivate('entries');
    if(!current(version))return;
    confirmed=check.entries.some(row=>matches(row,payload));
    if(!confirmed)throw Error('unconfirmed');
   }
   uncertain=null;
   form.dataset.entryId=entryId;
   form.dataset.revision=String(revision);
   await loadEntries();
   if(current(version))status.textContent=savedMessage(stamp);
  }catch{
   if(current(version))status.textContent=confirmed
    ?'Saved. The library could not refresh. Reopen your journal to see the entry.'
    :'Save could not be confirmed. Tap Save again to check the earlier attempt.';
  }finally{
   if(version===epoch)saving=false;
  }
 });
 const download=by('export-journal');
 download.addEventListener('click',async()=>{
  if(!key||locked||download.disabled)return;
  if(!window.confirm('Download all saved journal entries as an unencrypted JSON file? Anyone with the file can read it.'))return;
  const version=epoch;
  download.disabled=true;
  try{
   if(!await loadEntries()||!current(version)||locked)return;
   if(!cache.length){status.textContent='There are no saved entries to download.';return;}
   const items=cache.map(({date,title,kind,text})=>({date,title,kind,text}));
   const file=new Blob([JSON.stringify({version:1,entries:items},null,2)],{type:'application/json'});
   const url=URL.createObjectURL(file);
   try{
    const link=document.createElement('a');
    link.href=url;link.download='kindelora-reflect.json';link.click();
    status.textContent='Download requested. Keep your copy private.';
   }finally{setTimeout(()=>URL.revokeObjectURL(url),1500);}
  }catch{if(current(version))status.textContent='Download could not be confirmed. Please try again.';}
  finally{download.disabled=false;}
 });
 by('print-journal').addEventListener('click',()=>{
  const period=window.prompt('Enter report period: weekly or monthly','weekly');
  if(!['weekly','monthly'].includes(period)||!cache.length)return;
  const now=new Date(),days=period==='weekly'?7:31,cut=now.getTime()-days*86400000;
  const items=cache.filter(x=>Date.parse(x.date||'1970-01-01')>=cut);
  const report=new Blob(['<!doctype html><title>KINDELORA REFLECT report</title><main><h1>'+period+' private reflection report</h1>'+items.map(x=>'<section><h2>'+escapeHTML(x.title||'Private reflection')+'</h2><p>'+escapeHTML(x.text)+'</p></section>').join('')+'</main><style>body{font:16px Georgia;margin:40px}p{white-space:pre-wrap}</style>'],{type:'text/html'});
  const url=URL.createObjectURL(report),win=window.open(url,'_blank');if(win)setTimeout(()=>{win.addEventListener('load',()=>win.print(),{once:true});setTimeout(()=>URL.revokeObjectURL(url),60000)},100);
 });
 function escapeHTML(v){
  return String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
 }
 function suspend(){
  const beforeSetup=!setup.hidden&&!ack.disabled;
  if(locked&&setup.hidden&&unlock.hidden){disconnect();return;}
  lock('Journal locked when the page was hidden.');
  if(beforeSetup){
   setup.hidden=false;
   unlock.hidden=true;
   status.textContent='Setup paused. Generate a new code to continue. Any previous unconfirmed code is no longer valid.';
  }
 }
 retry.addEventListener('click',()=>{if(!retry.hidden&&locked)init();});
 window.addEventListener('offline',disconnect);
 window.addEventListener('online',reconnect);
 window.addEventListener('pageshow',event=>{
  if(event.persisted){
   disconnect();
   reconnect();
  }
 });
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
   if(!disconnected)suspend();
  }else reconnect();
 });
 window.addEventListener('pagehide',()=>lock('Private journal closed.'));
 init();
})();
