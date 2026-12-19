'use strict';
(()=>{
 const by=id=>document.getElementById(id);
 const status=by('journal-status'),setup=by('setup-panel'),unlock=by('unlock-panel'),journal=by('journal-panel');
 const input=by('recovery-input'),entries=by('entries'),form=by('entry-form');
 let key=null,cache=[],locked=false;
 const hexBytes=v=>Uint8Array.from(v.match(/.{2}/g).map(x=>parseInt(x,16)));
 const bytesHex=b=>Array.from(b,b=>b.toString(16).padStart(2,'0')).join('');
 const randomHex=n=>bytesHex(crypto.getRandomValues(new Uint8Array(n)));
 const enc=new TextEncoder(),dec=new TextDecoder();
 async function derive(code,salt){
  const base=await crypto.subtle.importKey('raw',enc.encode(code),{name:'PBKDF2'},false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:hexBytes(salt),iterations:250000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }
 async function fetchJSON(url,options={}){
  const r=await fetch(url,{credentials:'same-origin',cache:'no-store',headers:{accept:'application/json',...(options.headers||{})},...options});
  let data={};try{data=await r.json()}catch{}
  if(r.status===401)throw Error('sign_in');
  if(!r.ok)throw Error(data.error||'unavailable');
  return data;
 }
 function lock(message='Journal locked.'){
  key=null;cache=[];locked=true;entries.replaceChildren();journal.hidden=true;unlock.hidden=false;setup.hidden=true;status.textContent=message;
 }
 async function decryptEntry(record){
  if(!key)return null;
  const aad=enc.encode('reflect-entry:'+record.entryId+':'+record.revision);
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:hexBytes(record.iv),additionalData:aad,tagLength:128},key,hexBytes(record.ciphertext));
  const data=JSON.parse(dec.decode(bytes));if(!data||typeof data.text!=='string'||data.text.length>20000||typeof data.title!=='string'||typeof data.date!=='string'||!/^(free|gratitude|small-victory|memory|future|weekly|monthly)$/.test(data.kind))throw Error('invalid_entry');
  return {...data,entryId:record.entryId,revision:record.revision,createdAt:record.createdAt,updatedAt:record.updatedAt};
 }
 async function loadEntries(){
  const data=await fetchJSON('/api/reflect/entries');
  cache=[];for(const record of data.entries||[])cache.push(await decryptEntry(record));
  cache=cache.filter(Boolean);renderEntries();
 }
 function renderEntries(){
  entries.replaceChildren();
  if(!cache.length){const p=document.createElement('p');p.textContent='No private reflections saved yet.';entries.append(p);return;}
  for(const item of cache){
   const article=document.createElement('article');article.className='entry';
   const time=document.createElement('time');time.dateTime=item.date;time.textContent=item.date;
   const h=document.createElement('h3');h.textContent=item.title||'Private reflection';
   const p=document.createElement('p');p.textContent=item.text;
   const open=document.createElement('button');open.type='button';open.textContent='Edit';open.addEventListener('click',()=>{by('entry-date').value=item.date;by('entry-kind').value=item.kind;by('entry-title').value=item.title;by('entry-text').value=item.text;form.dataset.entryId=item.entryId;form.dataset.revision=String(item.revision);window.scrollTo({top:0,behavior:'smooth'})});
   const remove=document.createElement('button');remove.type='button';remove.textContent='Delete';remove.addEventListener('click',async()=>{
    if(!window.confirm('Delete this private reflection?'))return;
    try{await fetchJSON('/api/reflect/entries',{method:'DELETE',headers:{'content-type':'application/json'},body:JSON.stringify({entryId:item.entryId})});if(form.dataset.entryId===item.entryId){delete form.dataset.entryId;delete form.dataset.revision;}await loadEntries();status.textContent='Private reflection deleted.';}catch{status.textContent='The reflection could not be deleted.';}
   });
   article.append(time,h,p,open,remove);entries.append(article);
  }
 }
 async function init(){
  try{
   const ent=await fetchJSON('/api/member/entitlement');
   if(!ent.authenticated||!ent.plus){status.textContent='REFLECT journaling is available with a verified PLUS membership or active trial.';document.querySelector('.hero').hidden=true;return;}
   const vault=await fetchJSON('/api/reflect/vault');
   if(vault.available){setup.hidden=true;unlock.hidden=false;status.textContent='Your vault is private and locked. Enter your recovery code to unlock it.';}
   else{unlock.hidden=true;setup.hidden=false;status.textContent='Create a private vault to begin.';}
  }catch(e){status.textContent=e.message==='sign_in'?'Sign in to your verified account to open your journal.':'Journal access is temporarily unavailable.';}
 }
 by('create-vault').addEventListener('click',async()=>{
  if(!crypto.subtle)return;setup.querySelector('button').disabled=true;
  try{
   const recovery=randomHex(24),salt=randomHex(32),iv=randomHex(12);
   const vaultKey=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
   const wrapKey=await derive(recovery,salt),wrapped=await crypto.subtle.wrapKey('raw',vaultKey,wrapKey,{name:'AES-GCM',iv:hexBytes(iv),tagLength:128});
   await fetchJSON('/api/reflect/vault',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({wrappedKey:bytesHex(new Uint8Array(wrapped)),salt,iv,kdfIterations:250000})});
   key=await crypto.subtle.importKey('raw',await crypto.subtle.exportKey('raw',vaultKey),{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   by('recovery-code').textContent=recovery;by('recovery').hidden=false;setup.querySelector('button').disabled=false;unlock.hidden=true;status.textContent='Vault created. Save your recovery code, then begin writing.';
   journal.hidden=false;locked=false;await loadEntries();
  }catch{setup.querySelector('button').disabled=false;status.textContent='The vault could not be created. Nothing was stored.';}
 });
 by('download-recovery').addEventListener('click',()=>{
  const text=by('recovery-code').textContent;const blob=new Blob(['KINDELORA REFLECT recovery code\n\n'+text+'\n\nKeep this private. KINDELORA cannot recover this code.\n'],{type:'text/plain'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='kindelora-reflect-recovery.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 });
 by('unlock-vault').addEventListener('click',async()=>{
  const code=input.value.trim();if(!/^[a-f0-9]{48}$/.test(code)){status.textContent='Enter the 48-character recovery code.';return;}
  try{
   const vault=await fetchJSON('/api/reflect/vault');if(!vault.available)return;
   const wrapKey=await derive(code,vault.salt),wrapped=hexBytes(vault.wrappedKey);
   const vaultKey=await crypto.subtle.unwrapKey('raw',wrapped,wrapKey,{name:'AES-GCM',iv:hexBytes(vault.iv),tagLength:128},{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   key=vaultKey;locked=false;unlock.hidden=true;journal.hidden=false;input.value='';status.textContent='Journal unlocked.';await loadEntries();
  }catch{lock('The recovery code is invalid or the vault is unavailable.');unlock.hidden=false;}
 });
 by('lock-vault').addEventListener('click',()=>lock());
 by('delete-vault').addEventListener('click',async()=>{
  if(!window.confirm('Delete every private REFLECT entry and recovery envelope? This cannot be undone.'))return;
  try{await fetchJSON('/api/reflect/vault',{method:'DELETE'});cache=[];key=null;setup.hidden=false;unlock.hidden=true;journal.hidden=true;status.textContent='Vault and private entries deleted.';}catch{status.textContent='The vault could not be deleted. Nothing was assumed deleted.';}
 });
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(!key||locked){status.textContent='Unlock the journal before saving.';return;}
  const text=by('entry-text').value.trim(),title=by('entry-title').value.trim();if(!text){status.textContent='Write a few words before saving.';return;}
  try{
   const entryId=form.dataset.entryId||'reflect-'+randomHex(16),revision=(Number(form.dataset.revision||0)+1);
   const plaintext=JSON.stringify({title,date:by('entry-date').value||new Date().toISOString().slice(0,10),kind:by('entry-kind').value,text});
   const iv=crypto.getRandomValues(new Uint8Array(12)),aad=enc.encode('reflect-entry:'+entryId+':'+revision);
   const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},key,enc.encode(plaintext)));
   await fetchJSON('/api/reflect/entries',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({entryId,revision,iv:bytesHex(iv),ciphertext:bytesHex(ciphertext)})});
   form.dataset.entryId=entryId;form.dataset.revision=String(revision);status.textContent='Private reflection saved.';await loadEntries();
  }catch{status.textContent='The private reflection could not be saved.';}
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
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&!locked)lock('Journal locked when the page is hidden.')});
 window.addEventListener('pagehide',()=>lock('Private journal closed.'));
 init();
})();
