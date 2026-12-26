'use strict';
(()=>{
 const by=id=>document.getElementById(id);
 const status=by('journal-status'),setup=by('setup-panel'),unlock=by('unlock-panel'),journal=by('journal-panel');
 const input=by('recovery-input'),entries=by('entries'),form=by('entry-form');
 let key=null,cache=[],readOnly=false,locked=true,epoch=0,pendingCode='';
 const confirm=by('confirm-vault'),ack=by('backup-ack'),create=by('create-vault');
 let saving=false,uncertain=null,changes=0;
 let clean=0,visible=[],unreadable=0;
 function libraryHealth(count){
  unreadable=count;
  by('library-warning').hidden=count===0;
  by('partial-preview').hidden=count===0;
  by('unreadable-count').textContent=count
   ?count+(count===1?' entry could':' entries could')+' not be opened. '+cache.length+' readable.'
   :'';
  by('export-journal').disabled=count>0;
  by('export-journal').textContent=count?'Full download unavailable':'Download all entries (JSON)';
 }
 const chosen=new Map();
 const search=by('library-search'),period=by('library-period'),report=by('print-report');
 const kindFilter=by('library-kind'),from=by('library-from'),through=by('library-to');
 const types={free:'Free reflection',gratitude:'Gratitude','small-victory':'Small victory',memory:'Meaningful memory',future:'Future self',weekly:'Weekly reflection',monthly:'Monthly reflection'};
 let monthly=false;
 function resetFilters(range='all'){
  timelineRoot='';by('progress-filter').value='all';showTimeline();
  by('library-match').value='phrase';by('library-scope').value='both';by('library-order').value='recent';
  search.value='';period.value=range;kindFilter.value='all';
  from.value='';through.value='';by('custom-dates').hidden=true;
 }
 const preview=by('report-preview'),shell=by('journal-shell');
 let previewSelection=null,previewItems=[];
 const printButton=by('print-journal'),selectButton=by('select-visible');
 const localDay=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
 const prompts={
  free:['What’s on my mind that I haven’t said out loud?','If today had a headline, what would it be?','What do I wish someone had asked me today?'],
  gratitude:['Who made today a little easier, and how?','What small comfort did I almost miss today?','What’s something ordinary I’d miss if it were gone?'],
  'small-victory':['What did I manage today that took more effort than anyone saw?','When did I give myself another chance?','What feels a little easier than it did a month ago?'],
  memory:['What sound or smell takes me straight back to that moment?','What did someone say that I want to remember?','If I could keep one detail of today, what would it be?'],
  future:['What would I like my future self to know about today?','What small step could make tomorrow kinder?','What do I hope I’ll still be making time for a year from now?'],
  weekly:['Which moment from this week keeps coming back to me?','What took energy this week, and what gave some back?','What would I like to do differently next week?'],
  monthly:['Where did I surprise myself this month?','What did I make space for, and what had to wait?','Which part of this month do I want to carry forward?']
 };
 let promptIndex=-1;
 function hidePrompt(){
  promptIndex=-1;
  by('prompt-card').hidden=true;
  by('writing-prompt').textContent='';
  by('suggest-prompt').textContent='Give me a starting point';
 }
 by('entry-kind').addEventListener('change',hidePrompt);
 by('hide-prompt').addEventListener('click',hidePrompt);
 by('suggest-prompt').addEventListener('click',()=>{
  if(locked||readOnly)return;
  const options=prompts[by('entry-kind').value];
  promptIndex=(promptIndex+1)%options.length;
  by('writing-prompt').textContent=options[promptIndex];
  by('prompt-card').hidden=false;
  by('suggest-prompt').textContent='Another question';
 });
 by('use-prompt').addEventListener('click',()=>{
  if(locked||readOnly||saving||promptIndex<0)return;
  const title=by('entry-title'),question=by('writing-prompt').textContent;
  if(title.value&&title.value!==question&&!window.confirm('Replace your current title with this question?'))return;
  title.value=question;changes++;draftState();hidePrompt();by('entry-text').focus();
 });
 function focusMode(on){
  shell.dataset.focus=on?'on':'off';
  by('writing-focus').setAttribute?.('aria-pressed',String(on));
  by('writing-focus').textContent=on?'Exit focus mode':'Focus mode';
 }
 by('writing-focus').addEventListener('click',()=>{
  if(!locked&&!readOnly)focusMode(shell.dataset.focus!=='on');
 });
 // Progress belongs to the encrypted draft. The server still sees only the
 // existing envelope. Never infer a plan from a member's title or prose.
 const progressMode=by('progress-mode'),progressGroup=by('progress-group');
 const progressSource=by('progress-source'),progressHint=by('progress-hint');
 const progressFilter=by('progress-filter'),timelineBar=by('timeline-bar');
 const outcomes=new Map([
  ['started',['I started','What helped you get started?']],
  ['continuing',['I kept going','What made it easier to keep going?']],
  ['adapted',['I changed my approach','What did you change, and what might you try next?']],
  ['paused',['I paused','What do you need before deciding what comes next?']],
  ['completed',['I completed it','What would you like to remember about this step?']]
 ]);
 let draftParent='',timelineRoot='';
 function validProgress(value,id){
  if(value?.type==='plan')return {type:'plan'};
  if(value?.type==='check'&&typeof value.parent==='string'&&/^reflect-[a-f0-9]{32}$/.test(value.parent)
    &&value.parent!==id&&outcomes.has(value.outcome))
   return {type:'check',parent:value.parent,outcome:value.outcome};
 }
 function draftProgress(){
  if(draftParent)return validProgress({type:'check',parent:draftParent,outcome:progressMode.value},form.dataset.entryId);
  return progressMode.value==='plan'?{type:'plan'}:undefined;
 }
 function describeProgress(){
  const root=draftParent&&cache.find(row=>row.entryId===draftParent);
  progressSource.textContent=draftParent?(root?'Checking in on '+root.date+' · '+(root.title||'Private reflection'):'The original reflection is unavailable.'):'';
  progressHint.textContent=draftParent?(outcomes.get(progressMode.value)?.[1]||'Choose what fits today. You can change direction at any time.')
   :progressMode.value==='plan'?'This entry will appear under My plans. Check in whenever you’re ready.':'';
 }
 function setProgress(progress){
  draftParent=progress?.parent||'';
  progressGroup.disabled=progressGroup.hidden=!draftParent;
  by('progress-plan-option').disabled=by('progress-plan-option').hidden=!!draftParent;
  by('progress-default').textContent=draftParent?'Choose your progress':'Regular entry';
  progressMode.value=progress?.outcome||(progress?.type==='plan'?'plan':'');
  describeProgress();
 }
 progressMode.addEventListener('change',describeProgress);
 function progressIndex(){
  const groups=new Map();
  for(const item of cache){
   const parent=item.progress?.parent;
   if(!parent)continue;
   if(!groups.has(parent))groups.set(parent,[]);
   groups.get(parent).push(item);
  }
  return groups;
 }
 function matchesProgress(item,groups){
  if(timelineRoot)return item.entryId===timelineRoot||item.progress?.parent===timelineRoot;
  if(progressFilter.value==='plans')return item.progress?.type==='plan'||groups.has(item.entryId);
  if(progressFilter.value==='checks')return item.progress?.type==='check';
  return true;
 }
 function timeline(root=''){
  resetFilters();timelineRoot=root;
  if(root)order.value='oldest';
  applyFilters();by(root?'exit-timeline':'progress-filter').focus();
 }
 by('exit-timeline').addEventListener('click',()=>timeline());
 progressFilter.addEventListener('change',()=>{timelineRoot='';applyFilters();});
 function showTimeline(){
  timelineBar.hidden=!timelineRoot;
  const root=timelineRoot&&cache.find(item=>item.entryId===timelineRoot);
  by('timeline-title').textContent=timelineRoot?(root?'Progress · '+(root.title||root.date):'Original reflection unavailable'):'';
 }
 function addProgress(article,item,groups){
  const related=groups.get(item.entryId)||[];
  const parent=item.progress?.parent||item.entryId;
  const isCheck=item.progress?.type==='check';
  const version=epoch;
  const live=()=>!locked&&current(version)&&!saving&&!previewSelection&&cache.includes(item)&&visible.includes(item);
  const line=document.createElement('p');
  line.className='progress-label';
  if(isCheck)line.textContent=outcomes.get(item.progress.outcome)[0];
  else if(related.length||item.progress?.type==='plan'){
   const latest=related.reduce((a,b)=>!a||b.date>a.date||b.date===a.date&&b.updatedAt>a.updatedAt?b:a,null);
   line.textContent=(item.progress?.type==='plan'?'My plan · ':'')+related.length+(related.length===1?' check-in':' check-ins')+
    (latest?' · '+latest.date+' · '+outcomes.get(latest.progress.outcome)[0]:'');
  }
  if(line.textContent)article.append(line);
  if(!timelineRoot&&(related.length||isCheck)){
   article.append(insightButton('View progress',()=>{if(live())timeline(parent);}));
  }
  if(readOnly||isCheck)return;
  article.append(insightButton('Check in',()=>{
   if(!live()||readOnly||!canSwitch())return;
   resetEditor();setProgress({parent});
   by('entry-title').value='My check-in';
   by('entry-date').value=localDay(new Date());
   changes++;draftState();progressMode.focus();
   status.textContent='Choose your progress and write a few words. Your original entry stays unchanged.';
  }));
 }
 function serialiseDraft(title,text){
  return JSON.stringify({title,date:by('entry-date').value||localDay(new Date()),kind:by('entry-kind').value,text,progress:draftProgress()});
 }
 // The API allows 60,034 hex digits including the 16-byte authentication tag.
 const maxBytes=60034/2-16;
 function checkSize(){
  const text=by('entry-text').value.trim(),title=by('entry-title').value.trim();
  const bytes=text.length>20000?maxBytes+1:enc.encode(serialiseDraft(title,text)).length;
  const used=Math.max(text.length/20000,bytes/maxBytes);
  const percent=Math.min(100,Math.floor(used*100));
  by('writing-count').textContent=text?percent+'% of entry space used':'';
  by('writing-meter').value=percent;
  by('writing-limit').textContent=used>1?'This reflection is too long to save. Shorten it or split it into two entries. Your draft is still here.':
   used>=.9?'Almost full. Some characters take more space than others.':'';
  by('save-entry').disabled=used>1;
  return used<=1;
 }
 function draftState(){
  checkSize();
  by('editor-mode').textContent=form.dataset.entryId?'Editing saved reflection':'New reflection';
  by('draft-status').textContent=changes!==clean
   ?'Unsaved changes. Save before switching apps or locking your journal.'
   :form.dataset.entryId?'Saved. Choose New entry to start a separate reflection.':'Save before switching apps. Returning requires your recovery code. Unsaved words are cleared when you leave or go offline.';
 }
 form.addEventListener('input',()=>{changes++;draftState();});
 function canSwitch(){
  if(story.pending()){status.textContent='Finish or discard your recording first.';return false;}
  if(saving||locked||readOnly)return false;
  if(uncertain){status.textContent='Tap Save again to check the earlier attempt first.';return false;}
  return changes===clean||window.confirm('Discard the unsaved changes in this draft?');
 }
 function resetEditor(){
  story.reset();
  form.reset();setProgress();hidePrompt();
  delete form.dataset.entryId;
  delete form.dataset.revision;
  clean=changes;
  draftState();
 }
 by('new-entry').addEventListener('click',()=>{
  if(!canSwitch())return;
  resetEditor();
  by('entry-text').focus();
  status.textContent='Ready for a new reflection.';
 });
 const matches=(row,payload)=>row?.entryId===payload.entryId&&row.revision===payload.revision&&
  row.iv===payload.iv&&row.ciphertext===payload.ciphertext;
 const savedMessage=stamp=>changes===stamp?'Private reflection saved.':'Earlier version saved. Save again to keep your newer changes.';
 const retry=by('retry-access');
 const offline=()=>window.navigator?.onLine===false;
 let disconnected=false;
 const current=version=>version===epoch&&!document.hidden&&!offline();
 const copy=by('backup-copy'),copyResult=by('backup-result');
 const fileTitle='KINDELORA REFLECT recovery code';
 const fileWarning='Keep this private. KINDELORA cannot recover this code.';
 function parseRecovery(value){
  let text=value.trim();
  // Password inputs discard line breaks when pasting a complete file.
  if(text.startsWith(fileTitle)&&text.endsWith(fileWarning)){
   text=text.slice(fileTitle.length,-fileWarning.length).trim();
  }
  const code=text.replace(/[ \t\r\n-]/g,'').toLowerCase();
  return /^[a-f0-9]{48}$/.test(code)?code:'';
 }
 function checkCopy(){
  if(!pendingCode||setup.hidden||ack.disabled)return false;
  const matches=parseRecovery(copy.value)===pendingCode;
  copy.value='';
  copyResult.textContent=matches?'Your saved copy matches this code.':'That copy does not match. Save the code shown above and check again.';
  if(!matches){ack.checked=false;confirm.disabled=true;}
  return matches;
 }
 by('check-backup').addEventListener('click',checkCopy);
 copy.addEventListener('input',()=>{copyResult.textContent='';});
 function clearSetup(){
  copy.value='';copyResult.textContent='';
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
 const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
 async function derive(code,salt){
  const base=await crypto.subtle.importKey('raw',enc.encode(code),{name:'PBKDF2'},false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:hexBytes(salt),iterations:250000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['wrapKey','unwrapKey']);
 }
 async function fetchJSON(url,options={}){
  const version=epoch;
  const scoped=url==='/api/reflect/entries'||options.headers?.['x-reflect-read']==='entries';
  const scope=scoped?{'x-reflect-vault':vaultId||''}:{};
  const r=await fetch(url,{...options,mode:'same-origin',credentials:'same-origin',redirect:'error',
   cache:'no-store',referrer:'',referrerPolicy:'same-origin',headers:{accept:'application/json',...options.headers,...scope}});
  if(r.status===401||r.status===403){
   if(version===epoch&&!locked)lock('Access has changed. Sign in again to open your journal.');
   throw Error('sign_in');
  }
  const data=await r.json();
  if(scoped&&!r.ok&&version===epoch&&!locked&&['vault_changed','vault_required'].includes(data?.error)){
   lock('Your journal or signed-in account changed. Reload and unlock the current journal. Unsaved changes were cleared for privacy.');
   unlock.hidden=true;retry.hidden=false;
  }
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
  if(readOnly||locked){focusMode(false);hidePrompt();}
  if(readOnly&&previewSelection){stopReading();clearRecap();resetPlan();}
  story.sync();
  form.hidden=!key||readOnly;
  by('owner-notice').hidden=!readOnly;by('review-history').hidden=readOnly;
 }
 function lock(message='Journal locked.'){
  epoch++;
  clearDeletion();
  by('retry-library').disabled=false;
  saving=false;uncertain=null;
  clearSetup();
  input.value='';
  resetEditor();
  resetFilters();visible=[];chosen.clear();updateSelection();
  closeReport(false);by('library-count').textContent='';
  key=null;cache=[];libraryHealth(0);locked=true;setOwnerMode(false);entries.replaceChildren();journal.hidden=true;unlock.hidden=false;setup.hidden=true;status.textContent=message;
 }
 async function decryptEntry(record){
  if(!key)return null;
  if(!record||typeof record.entryId!=='string'||!/^reflect-[a-f0-9]{32}$/.test(record.entryId)||
   !Number.isSafeInteger(record.revision)||record.revision<1||record.revision>2147483647||
   typeof record.iv!=='string'||!/^[a-f0-9]{24}$/.test(record.iv)||
   typeof record.ciphertext!=='string'||record.ciphertext.length<34||record.ciphertext.length>60034||
   record.ciphertext.length%2||!/^[a-f0-9]+$/.test(record.ciphertext))throw Error('invalid_entry');
  const aad=enc.encode('reflect-entry:'+record.entryId+':'+record.revision);
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:hexBytes(record.iv),additionalData:aad,tagLength:128},key,hexBytes(record.ciphertext));
  let data;
  try{data=JSON.parse(dec.decode(bytes));}catch{throw Error('invalid_entry');}
  if(!data||typeof data.text!=='string'||data.text.length>20000||typeof data.title!=='string'||typeof data.date!=='string'||!/^(free|gratitude|small-victory|memory|future|weekly|monthly)$/.test(data.kind))throw Error('invalid_entry');
  return {...data,progress:validProgress(data.progress,record.entryId),entryId:record.entryId,revision:record.revision,createdAt:record.createdAt,updatedAt:record.updatedAt};
 }
 async function loadEntries(){
  const version=epoch;
  const data=await readPrivate('entries');
  const rows=[];
  for(const record of data.entries){
   if(!current(version)||locked)return;
   try{
    rows.push(await decryptEntry(record));
   }catch(error){
    // Only isolate failures specific to this record. Never reinterpret a
    // network, session, vault or general runtime failure as a missing entry.
    if(error.name!=='OperationError'&&error.message!=='invalid_entry')throw error;
   }
  }
  if(!current(version)||locked)return;
  if(data.readOnly===true)setOwnerMode(true);
  cache=rows.filter(Boolean);describeProgress();libraryHealth(data.entries.length-cache.length);renderEntries();
  return true;
 }
 function updateSelection(){
  by('library-count').textContent=visible.length+' of '+cache.length+(unreadable?' readable shown · ':' shown · ')+chosen.size+' selected';
  printButton.disabled=!chosen.size;
  selectButton.disabled=!visible.length;
  selectButton.textContent=visible.length&&chosen.size===visible.length?'Clear selection':'Select all shown';
 }
 function filterDates(now){
  const today=localDay(now),year=now.getFullYear(),month=now.getMonth();
  if(period.value==='custom')return [from.value,through.value];
  if(period.value==='week')return [localDay(new Date(year,month,now.getDate()-6)),today];
  if(period.value==='year')return [localDay(new Date(year,0,1)),today];
  if(period.value==='last-year')return [localDay(new Date(year-1,0,1)),localDay(new Date(year-1,11,31))];
  if(period.value==='quarter')return [localDay(new Date(year,month-month%3,1)),today];
  if(period.value==='month')return [localDay(new Date(year,month,1)),today];
  if(period.value==='previous')return [localDay(new Date(year,month-1,1)),localDay(new Date(year,month,0))];
  return null;
 }
 function applyFilters(){
  chosen.clear();
  renderEntries();
 }
 search.addEventListener('input',applyFilters);
 period.addEventListener('change',()=>{
  by('custom-dates').hidden=period.value!=='custom';
  applyFilters();
 });
 kindFilter.addEventListener('change',applyFilters);
 from.addEventListener('input',applyFilters);
 through.addEventListener('input',applyFilters);
 by('clear-filters').addEventListener('click',()=>{resetFilters();applyFilters();});
 selectButton.addEventListener('click',()=>{
  if(chosen.size===visible.length)chosen.clear();
  else for(const item of visible)chosen.set(item.entryId,item.revision);
  renderEntries();
 });
 const matchMode=by('library-match'),scope=by('library-scope'),order=by('library-order');
 for(const control of [matchMode,scope,order])control.addEventListener('change',applyFilters);
 function searchPlan(){
  const query=search.value.trim().slice(0,120);
  if(!query)return null;
  const terms=matchMode.value==='all'||matchMode.value==='any'
   ?Array.from(new Set(query.split(/\s+/u))):[query];
  const patterns=terms.sort((a,b)=>b.length-a.length).map(term=>term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const checks=patterns.map(pattern=>new RegExp(pattern,'iu'));
  const mark=new RegExp(patterns.join('|'),'giu');
  const title=scope.value!=='words',words=scope.value!=='title';
  return {title,words,mark,matches(item){
   const found=re=>(title&&re.test(item.title))||(words&&re.test(item.text));
   return matchMode.value==='any'?checks.some(found):checks.every(found);
  }};
 }
 function showMatches(node,text,pattern){
  if(!pattern){node.textContent=text;return;}
  let at=0,count=0;
  // Bound generated nodes on long or repetitive passages. Keep all original text.
  for(const hit of text.matchAll(pattern)){
   if(count++===40)break;
   const mark=document.createElement('mark');
   mark.textContent=hit[0];
   node.append(text.slice(at,hit.index),mark);at=hit.index+hit[0].length;
  }
  node.append(text.slice(at));
 }
 function renderEntries(){
  const bounds=filterDates(new Date()),plan=searchPlan();
  const invalid=period.value==='custom'&&(!from.value||!through.value||from.value>through.value);
  const groups=progressIndex();showTimeline();
  visible=cache.filter(item=>!invalid&&matchesProgress(item,groups)&&(!kindFilter.value||kindFilter.value==='all'||item.kind===kindFilter.value)&&(!bounds||(item.date>=bounds[0]&&item.date<=bounds[1]))&&
   (!plan||plan.matches(item)))
   .sort((a,b)=>b.date.localeCompare(a.date));
  const revisions=new Map(visible.map(item=>[item.entryId,item.revision]));
  for(const [id,revision] of chosen)if(revisions.get(id)!==revision)chosen.delete(id);
  updateSelection();
  entries.replaceChildren();
  if(invalid){
   by('library-count').textContent=!from.value||!through.value?'Choose both dates to see entries.':'The end date must be on or after the start date.';
   return;
  }
  if(!visible.length){const p=document.createElement('p');p.textContent=cache.length?'No matches. Try clearing your filters.':unreadable?'No entries could be opened. Check your entries again.':'No private reflections saved yet.';entries.append(p);return;}
  const shown=order.value==='oldest'?visible.slice().reverse():visible;
  for(const item of shown){
   const article=document.createElement('article');article.className='entry';
   const time=document.createElement('time');time.dateTime=item.date;time.textContent=item.date+' · '+types[item.kind];
   const h=document.createElement('h3');showMatches(h,item.title||'Private reflection',item.title&&plan?.title&&plan.mark);
   const p=document.createElement('p');showMatches(p,item.text,plan?.words&&plan.mark);
   const label=document.createElement('label'),box=document.createElement('input');
   label.textContent='Include in report';box.type='checkbox';box.checked=chosen.has(item.entryId);
   box.addEventListener('change',()=>{
    if(box.checked)chosen.set(item.entryId,item.revision);else chosen.delete(item.entryId);
    updateSelection();
   });
   label.append(box);
   const open=document.createElement('button');open.type='button';open.textContent='Edit';
   open.addEventListener('click',()=>{
    if(!canSwitch())return;
    story.reset();setProgress(item.progress);hidePrompt();by('entry-date').value=item.date;by('entry-kind').value=item.kind;
    by('entry-title').value=item.title;by('entry-text').value=item.text;
    form.dataset.entryId=item.entryId;form.dataset.revision=String(item.revision);
    clean=changes;draftState();by('entry-text').focus();
   });
   const remove=document.createElement('button');remove.type='button';remove.textContent='Delete';remove.addEventListener('click',async()=>{
    if(form.dataset.entryId===item.entryId&&changes!==clean){status.textContent='Save or discard your draft before deleting this entry.';return;}
    const warning=groups.has(item.entryId)?'Delete this reflection? Its check-ins will remain as separate private entries.':'Delete this private reflection?';
    if(saving||locked||uncertain||!window.confirm(warning))return;
    const version=epoch;
    if(story.pending()){status.textContent='Finish or discard your recording first.';return;}
  saving=true;
    let deleted=false;
    try{
     const {entryId,revision}=item;
     const result=await fetchJSON('/api/reflect/entries',{method:'DELETE',headers:{'content-type':'application/json'},body:JSON.stringify({entryId,revision})});
     if(!current(version))return;
     if(result.deleted!==true||result.entryId!==entryId||result.revision!==revision)throw Error('unconfirmed');
     deleted=true;
     if(form.dataset.entryId===entryId){
      if(changes===clean)resetEditor();
      else{delete form.dataset.entryId;delete form.dataset.revision;draftState();}
     }
     await loadEntries();
     if(current(version))status.textContent='Private reflection deleted.';
    }catch(error){
     if(current(version))status.textContent=deleted?'Deleted. Reopen the journal to refresh your library.':
      error.message==='revision_conflict'?'This entry changed or was already deleted. Reopen your journal to check.':'Deletion could not be confirmed. Reopen your journal to check.';
    }finally{if(version===epoch)saving=false;}
   });
   article.append(time,h,p,label);if(!readOnly)article.append(open);article.append(remove);addProgress(article,item,groups);entries.append(article);
  }
 }
 function disconnect(){
  suspend('You’re offline. Your journal is locked. Reconnect to check your access again.');
 }
 function reconnect(){
  if(!disconnected||offline()||document.hidden)return;
  // Clear any fields the browser restored while the page was suspended.
  suspend();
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
    vaultId=vault.vaultId;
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
  if(copy.value&&!checkCopy())return;
  const version=++epoch,recovery=pendingCode;
  let confirmedSetup=false;
  confirm.disabled=ack.disabled=by('cancel-setup').disabled=true;
  try{
   const salt=randomHex(32),iv=randomHex(12);
   const vaultKey=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
   const wrapKey=await derive(recovery,salt);
   const wrapped=await crypto.subtle.wrapKey('raw',vaultKey,wrapKey,{name:'AES-GCM',iv:hexBytes(iv),tagLength:128});
   if(!current(version))return;
   const payload={wrappedKey:bytesHex(new Uint8Array(wrapped)),salt,iv,kdfIterations:250000};
   let receipt;
   try{
    receipt=await fetchJSON('/api/reflect/vault',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
   }catch(error){
    if(!current(version))return;
    if(error.message==='vault_exists'||error.message==='sign_in')throw error;
    // A failed response may follow a committed write. Never submit a second PUT.
   }
   if(!current(version))return;
   const result=await readPrivate('vault');
   if(!current(version))return;
   if(!result.available||typeof result.vaultId!=='string'||!/^[a-f0-9]{64}$/.test(result.vaultId)||
      (receipt?.vaultId&&receipt.vaultId!==result.vaultId)||
      !Object.keys(payload).every(field=>result[field]===payload[field]))throw Error('unconfirmed');
   confirmedSetup=true;
   const imported=await crypto.subtle.unwrapKey('raw',hexBytes(result.wrappedKey),wrapKey,
    {name:'AES-GCM',iv:hexBytes(result.iv),tagLength:128},{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   if(!current(version))return;
   clearSetup();
   vaultId=result.vaultId;key=imported;setOwnerMode(result.readOnly);
   setup.hidden=unlock.hidden=true;
   journal.hidden=false;
   locked=false;
   status.textContent='Vault created. Your journal is open.';
   await loadEntries();
  }catch(e){
   if(!current(version))return;
   lock(confirmedSetup?'Vault created. Keep your code. Your entries could not be loaded. Check your connection and unlock again.'
    :e.message==='vault_exists'?'A vault already exists. Use the original recovery code.'
    :'Setup could not be confirmed. Keep your saved code and check access before starting again.');
   if(!confirmedSetup){unlock.hidden=true;retry.hidden=false;}
  }finally{ack.disabled=by('cancel-setup').disabled=false;}
 });
 by('download-recovery').addEventListener('click',()=>{
  if(!pendingCode)return;
  const text=pendingCode;const blob=new Blob(['KINDELORA REFLECT recovery code\n\n'+text+'\n\nKeep this private. KINDELORA cannot recover this code.\n'],{type:'text/plain'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='kindelora-reflect-recovery.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 });
 by('unlock-vault').addEventListener('click',async()=>{
  const code=parseRecovery(input.value);input.value='';if(!code){status.textContent='Enter the 48-character recovery code.';return;}
  const version=++epoch;
  let phase='access';
  try{
   const vault=await readPrivate('vault');
   if(!current(version))return;
   if(!vault.available){unlock.hidden=true;setup.hidden=false;status.textContent='No vault was found. You can start setup.';return;}
   phase='unlock';
   const wrapKey=await derive(code,vault.salt),wrapped=hexBytes(vault.wrappedKey);
   const vaultKey=await crypto.subtle.unwrapKey('raw',wrapped,wrapKey,{name:'AES-GCM',iv:hexBytes(vault.iv),tagLength:128},{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
   if(!current(version))return;
   phase='entries';
   vaultId=vault.vaultId;key=vaultKey;setOwnerMode(vault.readOnly);locked=false;unlock.hidden=true;journal.hidden=false;input.value='';status.textContent='Journal unlocked.';await loadEntries();
  }catch{
   if(!current(version))return;
   lock(phase==='entries'?'Your code worked, but your entries could not be loaded. Check your connection and unlock again.'
    :phase==='unlock'?'This code could not open the journal. Check your saved copy and account.'
    :'Could not check journal access. Check your connection and sign-in, then try again.');
   if(phase==='access'){unlock.hidden=true;retry.hidden=false;}
  }
 });
 by('lock-vault').addEventListener('click',()=>lock());
 const deletion=by('delete-panel'),phrase=by('delete-phrase'),erase=by('confirm-delete');
 let vaultId=null,review=null;
 function clearDeletion(){
  review=null;deletion.hidden=true;phrase.value='';erase.disabled=true;
  by('delete-count').textContent='';by('delete-vault').disabled=false;
  by('unlock-vault').disabled=false;by('cancel-delete').disabled=false;
 }
 by('delete-vault').addEventListener('click',async()=>{
  if(!locked||unlock.hidden||by('delete-vault').disabled)return;
  const version=++epoch;
  input.value='';by('delete-vault').disabled=true;by('unlock-vault').disabled=true;
  try{
   const data=await fetchJSON('/api/reflect/read',{method:'POST',headers:{'x-reflect-read':'vault','x-reflect-delete-preview':'1'}});
   if(!current(version))return;
   if(!vaultId||data.vaultId!==vaultId||!Number.isSafeInteger(data.count)||data.count<0||
    typeof data.confirmation!=='string'||!/^[a-f0-9]{64}$/.test(data.confirmation))throw Error('changed');
   review=data;deletion.hidden=false;
   by('delete-count').textContent=data.count+(data.count===1?' saved entry':' saved entries')+' and the vault will be deleted.';
   phrase.focus();
  }catch{
   if(current(version)){clearDeletion();status.textContent='Could not verify this journal. Reload and check your account before trying again.';}
  }
 });
 phrase.addEventListener('input',()=>{erase.disabled=!review||phrase.value!=='DELETE';});
 by('cancel-delete').addEventListener('click',()=>{
  clearDeletion();status.textContent='Your journal was kept.';input.focus();
 });
 erase.addEventListener('click',async()=>{
  if(!review||erase.disabled||phrase.value!=='DELETE'||!locked||unlock.hidden)return;
  const version=++epoch,{count,confirmation}=review;
  review=null;erase.disabled=true;phrase.value='';by('cancel-delete').disabled=true;
  try{
   const result=await fetchJSON('/api/reflect/vault',{method:'DELETE',headers:{'x-reflect-delete-confirmation':confirmation}});
   if(!current(version))return;
   if(result.deleted!==true||result.count!==count)throw Error('unconfirmed');
   vaultId=null;lock('Vault and private entries deleted. Reload to check access for a new journal.');
   unlock.hidden=true;
  }catch(error){
   if(!current(version))return;
   clearDeletion();
   status.textContent=error.message==='vault_changed'?'Your journal changed. Review it again before deleting.':'Deletion could not be confirmed. Reload to check your journal.';
  }
 });
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(saving)return;if(readOnly){status.textContent='Writing requires active PLUS access.';return;}if(!key||locked){status.textContent='Unlock the journal before saving.';return;}
  const version=epoch;
  if(unreadable&&form.dataset.entryId&&!cache.some(row=>row.entryId===form.dataset.entryId)){
   status.textContent='This entry could not be reopened. Your draft is still here. Check entries again before saving.';
   return;
  }
  if(!checkSize())return;
  const text=by('entry-text').value.trim(),title=by('entry-title').value.trim();if(!text){status.textContent='Write a few words before saving.';return;}
  if(story.pending()){status.textContent='Finish or discard your recording first.';return;}
  if(draftParent&&!draftProgress()){status.textContent='Choose your progress before saving.';progressMode.focus();return;}
  if(!story.approved())return;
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
     clean=stamp;draftState();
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
   const plaintext=serialiseDraft(title,text);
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
   clean=stamp;draftState();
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
 const retryLibrary=by('retry-library');
 retryLibrary.addEventListener('click',async()=>{
  if(!key||locked||saving||previewSelection||!unreadable)return;
  const version=epoch;
  if(story.pending()){status.textContent='Finish or discard your recording first.';return;}
  saving=true;retryLibrary.disabled=true;
  try{
   if(!await loadEntries()||!current(version))return;
   status.textContent=unreadable?'Some entries still could not be opened.':'All saved entries opened.';
  }catch{
   if(current(version))status.textContent='Could not refresh your journal. Check your connection and try again.';
  }finally{
   if(version===epoch)saving=false;
   retryLibrary.disabled=false;
  }
 });
 const selectedFormat=by('selected-format'),selectedStatus=by('selected-status');
 function downloadEntries(rows,format,selected){
  const items=rows.map(({date,title,kind,text})=>({date,title,kind,text}));
  const content=format==='txt'
   ?'KINDELORA REFLECT · Private reflections\n\n'+items.map(item=>
     [item.date+' · '+types[item.kind],item.title||'Private reflection','',item.text].join('\n')
    ).join('\n\n———\n\n')+'\n'
   :JSON.stringify({version:1,entries:items},null,2);
  const file=new Blob([content],{type:format==='txt'?'text/plain;charset=utf-8':'application/json'});
  downloadFile(file,selected?'kindelora-reflect-selection.'+format:'kindelora-reflect.json');
 }
 function downloadFile(file,name){
  const url=URL.createObjectURL(file);
  try{
   const link=document.createElement('a');
   link.href=url;
   link.download=name;
   link.click();
  }finally{setTimeout(()=>URL.revokeObjectURL(url),1500);}
 }
 download.addEventListener('click',async()=>{
  if(!key||locked||saving||previewSelection)return;
  if(unreadable){retryLibrary.focus();return;}
  if(!window.confirm('Download every saved entry, including entries outside your filters, as an unencrypted JSON file? Anyone with the file can read it.'))return;
  const version=epoch;
  if(story.pending()){status.textContent='Finish or discard your recording first.';return;}
  saving=true;download.disabled=true;
  try{
   if(!await loadEntries()||!current(version)||locked)return;
   if(unreadable){status.textContent='Full download stopped because some entries could not be opened.';return;}
   if(!cache.length){status.textContent='There are no saved entries to download.';return;}
   downloadEntries(cache,'json',false);
   status.textContent='Download requested. Keep your copy private.';
  }catch{if(current(version))status.textContent='Download could not be confirmed. Please try again.';}
  finally{if(version===epoch){saving=false;download.disabled=unreadable>0;}}
 });
 for(const range of ['week','month']){
  by('review-'+range).addEventListener('click',()=>prepareReport('preview',range));
 }
 let pages=[],index=0,speechRun=0,speaking=false;
 const listenSummary=by('read-highlights'),stopSummary=by('stop-highlights'),summaryStatus=by('highlight-audio-status');
 const listen=by('read-entry'),stop=by('stop-reading'),voiceStatus=by('voice-status');
 function localVoice(){
  try{
   if(!window.SpeechSynthesisUtterance||!window.speechSynthesis?.cancel)return null;
   return window.speechSynthesis.getVoices().find(v=>v.localService===true&&/^en(-|$)/i.test(v.lang))||null;
  }catch{return null;}
 }
 function stopReading(){
  speechRun++;
  if(speaking){
   speaking=false;
   try{window.speechSynthesis.cancel();}catch{}
  }
  stop.hidden=true;listen.hidden=pages[index]?.[0].dataset.review==='all';
  voiceStatus.textContent='';
  listenSummary.hidden=false;stopSummary.hidden=true;summaryStatus.textContent='';
  by('read-recap').hidden=false;by('stop-recap').hidden=true;by('recap-voice').textContent='';
 }
 function showPage(next){
  if(!previewSelection||next<0||next>=pages.length)return;
  stopReading();
  index=next;listen.hidden=false;
  pages.forEach((pair,i)=>pair.forEach(node=>{node.dataset.review=i===index?'current':'other';}));
  by('show-all-pages').hidden=pages.length<2;
  by('show-all-pages').textContent='Show full report';
  by('review-position').textContent='Entry '+(index+1)+' of '+pages.length+' · Print includes all selected entries.';
  by('earlier-entry').disabled=index===0;
  by('later-entry').disabled=index===pages.length-1;
  by('write-review').hidden=readOnly;
  voiceStatus.textContent=localVoice()?'Use headphones to keep your words private.':'Listening requires an English voice marked as local by your browser.';
 }
 by('show-all-pages').addEventListener('click',()=>{
  if(!previewSelection)return;
  if(pages[0][0].dataset.review==='all'){showPage(index);return;}
  stopReading();
  pages.forEach(pair=>pair.forEach(node=>{node.dataset.review='all';}));
  by('show-all-pages').textContent='Return to entry';
  by('review-position').textContent='All '+pages.length+' selected entries';
  listen.hidden=true;
 });
 by('earlier-entry').addEventListener('click',()=>showPage(index-1));
 by('later-entry').addEventListener('click',()=>showPage(index+1));
 stop.addEventListener('click',()=>{stopReading();voiceStatus.textContent='Reading stopped.';});
 window.addEventListener('beforeprint',stopReading);
 listen.addEventListener('click',()=>readReview(false));
 listenSummary.addEventListener('click',()=>readReview(true));
 stopSummary.addEventListener('click',stopReading);
 function readReview(summary,narrating=false){
  if(!previewSelection||locked||saving||speaking||!current(epoch))return;
  if(narrating?(!recap||readOnly):summary?highlightBox.hidden:pages[index][0].dataset.review!=='current')return;
  const feedback=narrating?by('recap-voice'):summary?summaryStatus:voiceStatus;
  const words=narrating?recap.text:summary?highlightText.value:pages[index][1].textContent;
  if(!words.trim()){feedback.textContent='Add some words to listen to first.';return;}
  const voice=localVoice();
  if(!voice){feedback.textContent='No local English voice found. You can still read your words here.';return;}
  const subject=narrating?'recap':summary?(planTitle?'plan':'edited summary'):'entry';
  if(!window.confirm('Read this '+subject+' aloud using the voice your browser marks as local? People nearby may hear your words.'))return;
  const run=++speechRun,version=epoch;
  let start=0;
  speaking=true;listen.hidden=true;listenSummary.hidden=true;
  by('read-recap').hidden=true;by('stop-recap').hidden=!narrating;
  stop.hidden=summary||narrating;stopSummary.hidden=!summary;
  feedback.textContent='Reading this '+subject+' aloud…';
  function failed(){
   if(run!==speechRun)return;
   stopReading();feedback.textContent='Reading stopped. Your words are still here to read.';
  }
  function play(){
   if(run!==speechRun||!current(version)||locked||!previewSelection)return;
   if(summary&&(highlightBox.hidden||words!==highlightText.value)){stopReading();return;}
   if(start>=words.length){stopReading();feedback.textContent=narrating?'End of recap.':summary?(planTitle?'End of plan.':'End of summary.'):'End of entry.';return;}
   try{
    if(voice.localService!==true||!window.speechSynthesis.getVoices().some(v=>v.localService===true&&v.voiceURI===voice.voiceURI))return failed();
    let end=Math.min(start+180,words.length);
    if(end<words.length){
     const space=words.lastIndexOf(' ',end);
     if(space>start+80)end=space;
     if(/[\uD800-\uDBFF]/.test(words[end-1]))end--;
    }
    const part=new window.SpeechSynthesisUtterance(words.slice(start,end));
    start=end;
    part.voice=voice;part.lang=voice.lang;
    part.onend=play;part.onerror=failed;
    window.speechSynthesis.speak(part);
   }catch{failed();}
  }
  play();
 }
 // Extract original sentences only. Limit the work per entry and take at most
 // one excerpt per source. Prefer recurring words and spread picks over dates.
 function highlights(items){
  const frequency=new Map(),sources=[];
  const ignore=new Set('that this with from have just they were will been what when your their there about would could which into some really very today myself'.split(' '));
  for(const item of items){
   const lines=item.text.slice(0,4000).match(/[^.!?。！？\n]+[.!?。！？]*|[.!?。！？]+/gu)||[];
   const options=[],seen=new Set();
   for(const line of lines.slice(0,24)){
    const text=line.trim();
    if(!text)continue;
    const excerpt=text.length<=280?text:Array.from(text).slice(0,270).join('')+'…';
    const terms=new Set((excerpt.toLowerCase().match(/[\p{L}]{4,}/gu)||[]).filter(w=>!ignore.has(w)));
    for(const term of terms)seen.add(term);
    options.push({excerpt,terms});
   }
   if(!options.length)continue;
   for(const term of seen)frequency.set(term,(frequency.get(term)||0)+1);
   sources.push({date:item.date,options});
  }
  const ranked=sources.map(({date,options})=>{
   let score=-1,quote='';
   for(const {excerpt,terms} of options){
    let total=0;
    for(const term of terms)total+=frequency.get(term)-1;
    const value=total/Math.sqrt(terms.size||1);
    if(value>score){score=value;quote=excerpt;}
   }
   return {date,quote,score};
  }).sort((a,b)=>b.score-a.score);
  const selected=[],dates=new Set(),quotes=new Set();
  for(const spread of [true,false]){
   for(const item of ranked){
    if(selected.length===5)break;
    if(quotes.has(item.quote)||(spread&&dates.has(item.date)))continue;
    selected.push(item);dates.add(item.date);quotes.add(item.quote);
   }
  }
  return selected.sort((a,b)=>a.date.localeCompare(b.date)).map(x=>x.date+'\n'+x.quote).join('\n\n');
 }
 const highlightBox=by('highlight-box'),highlightText=by('highlight-text'),highlightNote=by('highlight-note');
 highlightText.addEventListener('input',()=>{if(!stopSummary.hidden)stopReading();});
 // Member-requested, literal topic counts only. Do not infer intent or health.
 const topics=[
  ['Rest',/\b(?:sleep|sleeping|bedtime|rest|resting|nap|naps)\b/iu,
   'Which evening routine would you like to keep or change?','Sleep Sanctuary','sleep-sanctuary'],
  ['Goals',/\b(?:goal|goals|progress|milestone|milestones|practice|practise|habit|habits)\b/iu,
   'What is one small step you want to take next?','Your guided journey','guided-journeys'],
  ['Quiet moments',/\b(?:calm|quiet|breath|breathing|pause|meditation|meditate)\b/iu,
   'When did you last have a moment to yourself?','Daily Calm','wb-category-daily-calm'],
  ['Connections',/\b(?:family|friends?|friendship|together|partner|siblings?|parents?|children)\b/iu,
   'Which shared moment stayed with you?','Your guided journey','guided-journeys'],
  ['Learning',/\b(?:learn|learned|learnt|learning|study|studying|skills?|lessons?)\b/iu,
   'What would you like to try again?','Your guided journey','guided-journeys'],
  ['Gratitude',/\b(?:gratitude|grateful|thankful|appreciate|appreciated|kindness)\b/iu,
   'Is there a moment of kindness you want to remember?','Your guided journey','guided-journeys']
 ];
 // Static prompts are writing aids, never conclusions about the member.
 const guides=new Map([
  ['Rest',['What made it easier to wind down on one particular evening?','Set aside five quiet minutes before bed.']],
  ['Goals',['Which part of this goal is small enough to try today?','Spend five minutes on the first step.']],
  ['Gratitude',['Which moment would you like to make room for again?','Write down one thing someone did that mattered to me.']],
  ['Quiet moments',['Where did you find a little space in your day?','Take a short pause between two tasks.']],
  ['Connections',['What kind of time together felt meaningful to you?','Make time for a conversation with someone I choose.']],
  ['Learning',['What helped you understand something new?','Practise one thing I want to remember.']],
  ['Your phrase',['What does this mean in your own words?','Try one small change and write about what happened.']]
 ]);
 const coach=by('growth-plan'),coachNote=by('growth-note');
 const fields=['meaning','step','cue','fallback','review'].map(id=>by('growth-'+id));
 let plan=null,planTitle='';
 function resetPlan(){
  plan=null;coach.hidden=true;coachNote.textContent='';
  by('growth-heading').textContent='';by('growth-question').textContent='';
  for(const field of fields){field.value='';field.placeholder='';}
 }
 function discardPlan(){
  return !plan||!fields.some(field=>field.value.trim())||window.confirm('Discard your unfinished plan?');
 }
 function openPlan(name,valid,historyQuestion){
  if(!valid()||readOnly||!discardPlan())return;
  if(!highlightBox.hidden&&!window.confirm('Replace the open draft with a new plan? Unsaved edits will be cleared.'))return;
  if(!valid())return;
  stopReading();clearHighlights();resetPlan();
  const [question,example]=guides.get(name);
  plan={valid,name,history:!!historyQuestion};
  by('growth-heading').textContent=name==='Your phrase'?'My next step':'My next step · '+name;
  by('growth-question').textContent=historyQuestion||question;
  fields[1].placeholder=example;
  coach.hidden=false;fields[0].focus();
 }
 by('growth-cancel').addEventListener('click',()=>{
  if(saving)return;
  resetPlan();insightToggle.focus();
 });
 by('growth-preview').addEventListener('click',()=>{
  if(!plan?.valid()||readOnly||story.pending())return;
  const [meaning,step,cue,fallback,reviewDate]=fields.map(field=>field.value.trim());
  if(!step){coachNote.textContent='Choose one small step in your own words.';fields[1].focus();return;}
  if(fields[4].validity?.valid===false||reviewDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(reviewDate)||reviewDate<localDay(new Date()))){
   coachNote.textContent='Choose today or a later date, or leave the date blank.';fields[4].focus();return;
  }
  const lines=[meaning&&'What matters to me\n'+meaning,'My next step\n'+step,
   cue&&'When I will try it\n'+cue,fallback&&'If the day gets busy\n'+fallback,
   reviewDate&&'Check in on '+reviewDate];
  const draft=lines.filter(Boolean).join('\n\n');
  if(draft.length>4000){coachNote.textContent='Shorten your plan to 4,000 characters.';return;}
  planTitle=by('growth-heading').textContent;
  stopReading();resetPlan();highlightText.value=draft;
  highlightBox.hidden=false;by('suggest-highlights').hidden=true;
  listenSummary.textContent='Listen to my plan';
  by('discard-highlights').textContent='Discard plan';
  highlightNote.textContent='Edit your plan before approving. Nothing has been saved or scheduled.';
  highlightText.focus();
 });
 function contextFor(topic,matches){
  const group=new Set(topic.sources);
  const related=matches.filter(other=>other!==topic&&other.target)
   .map(other=>({name:other.name,count:other.sources.filter(i=>group.has(i)).length}))
   .filter(other=>other.count>=2).sort((a,b)=>b.count-a.count);
  if(!related.length)return null;
  const note=document.createElement('p');
  note.className='related-topics';
  note.textContent='Also mentioned in these entries · '+related.map(other=>other.name+' ('+other.count+')').join(' · ')+'. Do these ideas feel connected to you?';
  return note;
 }
 const insightList=by('insight-list'),insightToggle=by('insight-toggle');
 const comparePhrase=by('compare-phrase'),splitDate=by('compare-date'),compareNote=by('compare-note');
 let insightGeneration=0;
 for(const input of [comparePhrase,splitDate])input.addEventListener('input',clearInsights);
 function resetComparison(){
  comparePhrase.value='';splitDate.value='';by('compare-settings').open=false;
  clearInsights();
 }
 // Keep all entries on a given day together. Use the actual number of
 // selected entries in each period, even when writing frequency varies.
 function comparison(items){
  const dates=[...new Set(items.map(item=>item.date))].sort();
  const boundary=splitDate.value||(dates.length>1?dates[Math.floor(dates.length/2)]:null);
  if(!boundary)return null;
  const before=items.filter(item=>item.date<boundary).length;
  if(!before||before===items.length)return null;
  return {boundary,before,after:items.length-before};
 }
 function clearInsights(){
  if(!plan?.history||!historySession)resetPlan();
  insightGeneration++;compareNote.textContent='';
  insightList.replaceChildren();insightList.hidden=true;
  insightToggle.textContent='Explore patterns in these entries';
  insightToggle.setAttribute?.('aria-expanded','false');
 }
 function insightButton(label,fn){
  const button=document.createElement('button');button.type='button';button.textContent=label;
  button.addEventListener('click',fn);return button;
 }
 // Only use check-ins included in this review. Never resolve a missing
 // parent from the wider library or infer intent from the member's prose.
 const nextSteps=new Map([
  ['started','Try repeating the smallest part that helped you begin.'],
  ['continuing','Choose one thing that made this easier and make room for it again.'],
  ['adapted','Try the revised approach once more and note what felt different.'],
  ['paused','You can leave this on hold. If you want to return, what would make it easier?'],
  ['completed','Take a moment to recognise what you did. Which part would you carry into another plan?']
 ]);
 function reviewProgress(items,valid){
  const selected=new Map(items.map(item=>[item.entryId,item]));
  const groups=new Map();
  items.forEach((item,index)=>{
   const parent=item.progress?.parent;
   if(!parent)return;
   if(!groups.has(parent))groups.set(parent,[]);
   groups.get(parent).push(index);
  });
  for(const [parent,indices] of groups){
   const card=document.createElement('section'),heading=document.createElement('h3');
   const root=selected.get(parent);
   heading.textContent='My progress · '+(root?.title||root?.date||'Selected check-ins');
   const history=document.createElement('p'),suggestion=document.createElement('p');
   const counts=new Map();
   for(const i of indices){
    const key=items[i].progress.outcome;
    counts.set(key,(counts.get(key)||0)+1);
   }
   history.textContent='In this selection · '+Array.from(counts,([key,n])=>outcomes.get(key)[0]+' ('+n+')').join(' · ');
   const latest=items[indices.at(-1)];
   const day=new Set(indices.filter(i=>items[i].date===latest.date).map(i=>items[i].progress.outcome));
   const question=day.size>1?'What would you like to take from these different experiences?':outcomes.get(latest.progress.outcome)[1];
   suggestion.textContent=latest.date+' · '+(day.size>1?'You chose different labels on this date. '+question:
    outcomes.get(latest.progress.outcome)[0]+'. '+nextSteps.get(latest.progress.outcome));
   card.append(heading,history,suggestion);
   let cursor=indices.length-1;
   const label=()=> 'Read check-in '+(cursor+1)+' of '+indices.length+' · '+items[indices[cursor]].date;
   const read=insightButton(label(),()=>{
    if(!valid())return;
    const i=indices[cursor];showPage(i);
    const title=pages[i][0];title.tabIndex=-1;title.focus();
    cursor=(cursor+1)%indices.length;read.textContent=label();
   });
   card.append(read);
   if(!readOnly)card.append(insightButton('Reflect on my progress',()=>{
    if(!valid()||readOnly||story.pending())return;
    if(!highlightBox.hidden&&!window.confirm('Discard the open draft and start a new reflection?'))return;
    if(valid())startReflection('',question);
   }));
   insightList.append(card);
  }
  return groups.size;
 }
 insightToggle.addEventListener('click',()=>{
  if(!previewSelection||locked||saving||!current(epoch))return;
  if(!insightList.hidden){clearInsights();return;}
  const generation=insightGeneration;
  const selected=previewSelection,version=epoch,items=previewItems.slice().reverse();
  const valid=()=>generation===insightGeneration&&!locked&&!saving&&current(version)&&previewSelection===selected&&!insightList.hidden;
  const split=comparison(items);
  if(splitDate.value&&!split){
   compareNote.textContent='Choose a date with selected entries both before it and on or after it.';return;
  }
  const term=comparePhrase.value.trim().slice(0,100).toLowerCase();
  const requested=topics.slice();
  if(term)requested.unshift(['Your phrase',{test:value=>value.toLowerCase().includes(term)},
   'What did these words mean to you then? What do they mean today?']);
  const matches=requested.map(([name,pattern,question,label,target])=>{
   const sources=[];
   items.forEach((entry,i)=>{
    if(pattern.test(entry.title)||pattern.test(entry.text))sources.push(i);
   });
   return {name,question,label,target,sources};
  }).filter(topic=>topic.sources.length>=(topic.target?2:1)).sort((a,b)=>b.sources.length-a.sources.length);
  const own=matches.find(topic=>!topic.target);
  const phraseResult=term?'Your phrase appears in '+(own?.sources.length||0)+' of '+items.length+' selected entries. ':'';
  compareNote.textContent=phraseResult+(split?'Comparing entries before '+split.boundary+' with those on or after that date.':'Select entries from different dates to compare periods.');
  insightList.hidden=false;insightToggle.textContent='Clear patterns';
  insightToggle.setAttribute?.('aria-expanded','true');
  const progressCount=reviewProgress(items,valid);
  if(!matches.length&&!progressCount){
   const empty=document.createElement('p');
   empty.textContent='No repeated topics found here. Try selecting more entries or exploring a different date range.';
   insightList.append(empty);return;
  }
  for(const topic of matches){
   const {name,question,label,target,sources}=topic;
   const card=document.createElement('section'),heading=document.createElement('h3');
   const prompt=document.createElement('p'),dates=new Set(sources.map(i=>items[i].date));
   heading.textContent=name+' · '+sources.length+' of '+items.length+' entries';
   prompt.textContent=dates.size+(dates.size===1?' date':' dates')+' · '+question;
   let cursor=0;
   const sourceLabel=()=> 'Read match '+(cursor+1)+' of '+sources.length+' · '+items[sources[cursor]].date;
   const source=insightButton(sourceLabel(),()=>{
    if(!valid())return;
    const i=sources[cursor];showPage(i);
    const title=pages[i][0];title.tabIndex=-1;title.focus();
    cursor=(cursor+1)%sources.length;source.textContent=sourceLabel();
   });
   const explore=insightButton('Explore '+label,()=>visitExperience(label,target,valid));
   const dismiss=insightButton('Dismiss',()=>{
    if(!valid())return;
    if(plan?.name===name&&!plan.history){
     if(!discardPlan())return;
     resetPlan();
    }
    card.remove();insightToggle.focus();
   });
   card.append(heading,prompt,source);
   if(target&&!readOnly)card.append(explore);
   if(split){
    const earlier=sources.filter(i=>items[i].date<split.boundary).length;
    const later=sources.length-earlier;
    const detail=document.createElement('p');detail.className='period-comparison';
    detail.textContent='Earlier · '+earlier+' of '+split.before+' entries. Later · '+later+' of '+split.after+' entries.';
    card.append(detail);
   }
   if(sources.length>1&&dates.size>1){
    for(const [label,i] of [['First mention',sources[0]],['Latest mention',sources.at(-1)]]){
     card.append(insightButton(label+' · '+items[i].date,()=>{
      if(!valid())return;
      showPage(i);pages[i][0].tabIndex=-1;pages[i][0].focus();
     }));
    }
   }
   if(!readOnly)card.append(insightButton('Reflect on this question',()=>{
    if(!valid()||readOnly||story.pending())return;
    if(!highlightBox.hidden&&!window.confirm('Discard the open draft and start a new reflection?'))return;
    if(valid())startReflection('',question);
   }));
   const context=contextFor(topic,matches);
   if(context)card.append(context);
   if(!readOnly)card.append(insightButton('Plan one small step',()=>openPlan(name,valid)));
   card.append(dismiss);insightList.append(card);
  }
 });
 // Each key maps to one complete, synthetic English sentence. These are the
 // only words eligible for MP3 export. No journal strings become asset paths.
 const sentences={
 "week":"Take a moment to look back at your week.",
 "month":"Take a moment to look back at your month.",
 "previous":"Take a moment to look back at last month.",
 "selection":"Take a moment to look back at the entries you chose.",
 "one":"You chose a single day. Which part of that day stays with you?",
 "open":"These entries leave room for your own interpretation. What stands out to you?",
 "Rest":"Words about rest came up on more than one day.",
 "Connections":"Words about time together or relationships came up on more than one day.",
 "Goals":"You returned to words about goals or practice on different days.",
 "Quiet moments":"Words about quiet moments or breathing came up on different days.",
 "Learning":"You used words about learning on more than one day.",
 "Gratitude":"You used words about gratitude or kindness on different days.",
 "both":"These two themes appeared together in the same entry. Do they feel connected to you?",
 "recent":"The first theme appeared only in the later half of the days you chose.",
 "early":"The first theme appeared only in the earlier half of the days you chose.",
 "steady":"The first theme appeared on both sides of the review period.",
 "started":"You marked a beginning. What helped you take that first step?",
 "continuing":"You marked a step you kept going with. What made it possible?",
 "paused":"You marked a pause. What might you need before deciding what comes next?",
 "adapted":"You marked a change in approach. What would you try again?",
 "completed":"You marked a step as complete. Take a moment to recognise what you did.",
 "mixed":"You chose different progress labels on the same day. Which feels most useful to revisit?",
 "tryRest":"If it feels right, set aside five quiet minutes before bed.",
 "tryConnections":"Perhaps you could make time for a conversation with someone you choose.",
 "tryGoals":"Consider spending just five minutes on one small part of a goal.",
 "tryQuiet moments":"You could leave a little space between two tasks today.",
 "tryLearning":"Pick one thing you want to remember and practise it once.",
 "tryGratitude":"You might write down one small act of kindness you remember.",
 "close":"What would you like to carry forward, in your own time?"
};
 const recapBox=by('recap-box'),recapText=by('recap-text'),recapNote=by('recap-note');
 const recapButton=by('build-recap'),recapFiles=by('recap-file'),recapDetails=by('recap-details');
 let recap=null;
 // The review already contains a verified snapshot. Restrict all evidence
 // to that snapshot, including when the library has other linked records.
 const historyPanel=by('history-panel'),historyToggle=by('history-toggle');
 const historyBody=by('history-body'),earlierMonth=by('earlier-month'),laterMonth=by('later-month');
 let historySession=null;
 function clearHistory(){
  historySession=null;
  historyPanel.hidden=true;historyToggle.hidden=readOnly;
  historyToggle.textContent='Look back over time';
  historyToggle.setAttribute?.('aria-expanded','false');
  historyBody.replaceChildren();earlierMonth.replaceChildren();laterMonth.replaceChildren();
  by('history-scope').textContent='';by('history-message').textContent='';
 }
 function monthLabel(month){
  return new Date(month+'-01T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
 }
 function historyLine(tag,words){
  const node=document.createElement(tag);node.textContent=words;return node;
 }
 function openHistory(){
  if(!previewSelection||locked||saving||readOnly||!current(epoch))return;
  const items=previewItems.slice().reverse(),months=new Map(),milestones=[];
  items.forEach((item,index)=>{
   const month=item.date.slice(0,7);
   if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return;
   if(!months.has(month))months.set(month,{days:new Set(),hits:new Map()});
   const bucket=months.get(month);
   bucket.days.add(item.date);
   if(item.kind==='small-victory'||item.progress?.outcome==='completed')milestones.push(index);
   for(const [name,pattern] of topics){
    if(!pattern.test(item.title)&&!pattern.test(item.text))continue;
    if(!bucket.hits.has(name))bucket.hits.set(name,{days:new Set(),indices:[]});
    const hit=bucket.hits.get(name);hit.days.add(item.date);hit.indices.push(index);
   }
  });
  const keys=[...months.keys()].sort();
  if(!keys.length)return;
  for(const select of [earlierMonth,laterMonth]){
   select.replaceChildren();
   for(const key of keys){
    const option=historyLine('option',monthLabel(key));option.value=key;select.append(option);
   }
  }
  earlierMonth.value=keys.at(-2)||keys[0];laterMonth.value=keys.at(-1);
  by('history-periods').hidden=keys.length<2;
  historySession={items,months,milestones,selection:previewSelection,version:epoch};
  by('history-scope').textContent=items.length+(items.length===1?' selected entry':' selected entries')+' · '+
   keys.length+(keys.length===1?' month':' months')+' · '+items[0].date+' to '+items.at(-1).date+
   (unreadable?' · Unreadable entries are excluded.':'');
  historyToggle.textContent='Close my history';historyToggle.setAttribute?.('aria-expanded','true');
  historyPanel.hidden=false;drawHistory();by('history-scope').focus();
 }
 function drawHistory(){
  const session=historySession;
  if(!session||locked||readOnly||saving||!current(session.version))return;
  const {items,months,milestones,selection,version}=session;
  const render=session.render={};
  const valid=()=>session===historySession&&render===session.render&&previewSelection===selection&&
   current(version)&&!locked&&!readOnly&&!saving;
  const a=earlierMonth.value,b=laterMonth.value;
  session.a=a;session.b=b;
  historyBody.replaceChildren();
  const note=by('history-message');
  if(months.size>1&&a>=b){
   note.textContent='Choose an earlier month that comes before the later month.';return;
  }
  function sources(label,indices){
   let cursor=0;
   const caption=()=>label+' '+(cursor+1)+' of '+indices.length+' · '+items[indices[cursor]].date;
   const button=insightButton(caption(),()=>{
    if(!valid())return;
    const i=indices[cursor];showPage(i);
    const title=pages[i][0];title.tabIndex=-1;title.focus();
    cursor=(cursor+1)%indices.length;button.textContent=caption();
   });
   return button;
  }
  const wins=historyLine('section','');
  wins.append(historyLine('h3','Milestones in this review'));
  if(milestones.length){
   wins.append(historyLine('p',milestones.length+(milestones.length===1?' entry':' entries')+
    ' marked as a small victory or a completed step. What helped you get there?'),sources('Revisit milestone',milestones));
  }else wins.append(historyLine('p','Mark an entry as a small victory or a check-in as completed to see it here.'));
  historyBody.append(wins);
  if(months.size>2){
   const timeline=historyLine('details','');
   timeline.className='search-options';
   timeline.append(historyLine('summary','See all '+months.size+' months with entries'));
   for(const [month,bucket] of months){
    const line=historyLine('p',monthLabel(month)+' · '+bucket.days.size+
     (bucket.days.size===1?' writing day':' writing days'));
    const labels=[...bucket.hits].map(([name,hit])=>name+' ('+hit.days.size+')');
    timeline.append(line,historyLine('p',labels.length?'Days with mentions · '+labels.join(' · '):'No matching themes'));
   }
   historyBody.append(timeline);
  }
  if(months.size===1){
   note.textContent='Choose entries from at least two months to compare them.';return;
  }
  const left=months.get(a),right=months.get(b);
  note.textContent='Each writing day counts once per theme. Months can be partial. Changes in wording may have many explanations.';
  let found=false;
  for(const [name] of topics){
   const first=left.hits.get(name),last=right.hits.get(name);
   if(!first&&!last)continue;
   found=true;
   const x=first?.days.size||0,y=last?.days.size||0;
   const delta=y*left.days.size-x*right.days.size;
   const sparse=Math.min(left.days.size,right.days.size)<3||x+y<2;
   const summary=sparse?'A limited sample':!x?'Only in the later month':!y?'Only in the earlier month':
    delta>0?'A larger share of writing days':delta<0?'A smaller share of writing days':'The same share of writing days';
   const question=sparse?guides.get(name)[0]:!x?'What brought this into your writing, and would you like to make room for it?':
    !y||delta<0?'Is this still a priority for you, even if you wrote about it less often?':
    delta>0?'What made you return to this topic? What would you like to do next?':
    'What, if anything, has changed in the way you think about this?';
   const card=historyLine('section','');
   card.append(historyLine('h3',name+' · '+summary));
   for(const [key,group,hit,n] of [[a,left,first,x],[b,right,last,y]]){
    const line=historyLine('p',monthLabel(key)+' · '+n+' of '+group.days.size+
     (group.days.size===1?' writing day':' writing days'));
    line.className='period-comparison';card.append(line);
    if(hit)card.append(sources('Read match',hit.indices));
   }
   const journey=name==='Rest'?'Rest and unwind':name==='Quiet moments'?'A little calm':'A little encouragement';
   card.append(historyLine('p',question),
    insightButton('Plan a step · '+name,()=>openPlan(name,valid,question)),
    historyLine('p','If this fits, try “'+journey+'” in Guided journeys.'),
    insightButton('Explore guided journeys',()=>visitExperience('Guided journeys','guided-journeys',valid)));
   historyBody.append(card);
  }
  if(!found)historyBody.append(historyLine('p','No matching themes in these months. You can explore your own phrase below.'));
 }
 function changeHistory(close){
  const session=historySession;
  if(!session)return;
  if(saving||locked||readOnly||(plan?.history&&!discardPlan())){
   earlierMonth.value=session.a;laterMonth.value=session.b;return;
  }
  if(plan?.history)resetPlan();
  if(close){clearHistory();historyToggle.focus();return;}
  drawHistory();
 }
 historyToggle.addEventListener('click',()=>historySession?changeHistory(true):openHistory());
 for(const select of [earlierMonth,laterMonth])select.addEventListener('change',()=>changeHistory(false));
 by('review-history').addEventListener('click',()=>prepareReport('history','all'));
 function clearRecap(){
  clearHistory();
  by('recap-phrases').replaceChildren();by('recap-phrases').hidden=true;
  by('find-phrases').setAttribute?.('aria-expanded','false');
  by('recap-panel').hidden=readOnly;
  recap=null;recapBox.hidden=true;recapButton.hidden=readOnly;recapFiles.disabled=false;
  recapText.textContent='';recapNote.textContent='';recapDetails.replaceChildren();
 }
 // Count a phrase once per writing day. Keep private wording out of the
 // narration vocabulary, downloads and outbound links.
 function repeatedPhrases(items){
  const phrases=new Map();
  const skip=new Set('this that these those with from they have when what then would were about some very there just been your will much into which really could today again more'.split(' '));
  for(const [i,item] of items.entries()){
   let previous='',end=0;
   const words=item.text.slice(0,4000);
   for(const token of words.matchAll(/[\p{L}\p{M}]+/gu)){
    const word=token[0].toLowerCase();
    const usable=word.length>=4&&word.length<=30&&!skip.has(word);
    if(previous&&usable&&/^[ \t]+$/.test(words.slice(end,token.index))){
     const phrase=previous+' '+word;
     if(!phrases.has(phrase)&&phrases.size<6000)phrases.set(phrase,new Map());
     const hits=phrases.get(phrase);
     if(hits&&!hits.has(item.date))hits.set(item.date,i);
    }
    previous=usable?word:'';
    end=token.index+token[0].length;
   }
  }
  return [...phrases].filter(([,hits])=>hits.size>=2).sort((a,b)=>b[1].size-a[1].size).slice(0,3);
 }
 by('find-phrases').addEventListener('click',()=>{
  if(!recap||locked||saving||readOnly||!current(epoch)||!previewSelection)return;
  const list=by('recap-phrases'),button=by('find-phrases');
  list.replaceChildren();list.hidden=!list.hidden;
  button.setAttribute?.('aria-expanded',String(!list.hidden));
  if(list.hidden)return;
  const active=recap,items=previewItems.slice().reverse();
  const phrases=repeatedPhrases(items);
  if(!phrases.length){
   const note=document.createElement('p');
   note.textContent='No repeated pairs found in this sample. You can still search for your own words below.';
   list.append(note);
  }
  for(const [phrase,hits] of phrases){
   const indices=[...hits.values()];
   let cursor=0;
   const label=()=> '“'+phrase+'” · '+hits.size+' days · Read '+items[indices[cursor]].date;
   const read=insightButton(label(),()=>{
    if(locked||saving||readOnly||recap!==active||!current(epoch)||list.hidden)return;
    const i=indices[cursor];showPage(i);
    const title=pages[i][0];title.tabIndex=-1;title.focus();
    cursor=(cursor+1)%indices.length;read.textContent=label();
   });
   list.append(read);
  }
 });
 function recapFor(items,range){
  const dates=[...new Set(items.map(item=>item.date))].sort();
  const keys=[['week','month','previous'].includes(range)?range:'selection'];
  const themes=topics.map(([name,pattern,,label,target])=>{
   const hits=items.filter(item=>pattern.test(item.title)||pattern.test(item.text));
   return {name,label,target,hits,days:new Set(hits.map(item=>item.date))};
  }).filter(t=>t.days.size>1).sort((a,b)=>b.days.size-a.days.size||b.hits.length-a.hits.length).slice(0,2);
  const [first,second]=themes;
  keys.push(...themes.map(t=>t.name));
  if(!first)keys.push(dates.length===1?'one':'open');
  if(first&&dates.length>=4){
   const split=dates[Math.floor(dates.length/2)];
   const before=first.hits.some(item=>item.date<split);
   const after=first.hits.some(item=>item.date>=split);
   keys.push(before?(after?'steady':'early'):'recent');
  }
  if(second&&first.hits.some(item=>second.hits.includes(item)))keys.push('both');
  const checks=items.filter(item=>item.progress?.type==='check');
  if(checks.length){
   const latest=checks.map(item=>item.date).sort().at(-1);
   const labels=new Set(checks.filter(item=>item.date===latest).map(item=>item.progress.outcome));
   keys.push(labels.size===1?[...labels][0]:'mixed');
  }
  if(first&&!keys.includes('paused')&&!keys.includes('mixed'))keys.push('try'+first.name);
  if(!keys.includes('one')&&!keys.includes('open'))keys.push('close');
  return {keys,themes,text:keys.map(k=>sentences[k]).join(' ')};
 }
 recapButton.addEventListener('click',()=>{
  if(locked||readOnly||saving||!previewSelection||!current(epoch)||recap)return;
  const items=previewItems.slice().reverse(),selection=previewSelection,version=epoch;
  const result=recap=recapFor(items,period.value);
  const valid=()=>recap===result&&current(version)&&!locked&&!readOnly&&!saving&&previewSelection===selection;
  recapText.textContent=result.text;
  recapBox.hidden=false;recapButton.hidden=true;
  for(const {name,label,target,hits,days} of result.themes){
   const row=document.createElement('section'),title=document.createElement('h3');
   title.textContent=name+' · '+days.size+' days · '+hits.length+' of '+items.length+' entries';
   let cursor=0;
   const caption=()=> 'Revisit '+(cursor+1)+' of '+hits.length+' · '+hits[cursor].date;
   const read=insightButton(caption(),()=>{
    if(!valid())return;
    const i=items.indexOf(hits[cursor]);showPage(i);
    const title=pages[i][0];title.tabIndex=-1;title.focus();
    cursor=(cursor+1)%hits.length;read.textContent=caption();
   });
   row.append(title,read,insightButton('Make a plan',()=>openPlan(name,valid)),
    insightButton('Explore '+label,()=>visitExperience(label,target,valid)));
   recapDetails.append(row);
  }
  recapText.focus();
 });
 function visitExperience(label,target,valid){
  if(!valid()||readOnly)return;
  if(!window.confirm('Lock your journal and open '+label+'? Unsaved words and edits will be cleared. No journal text will be sent.'))return;
  if(valid()){lock();window.location.assign('/wellbeing/member-hub.html#'+target);}
 }
 by('read-recap').addEventListener('click',()=>readReview(false,true));
 by('stop-recap').addEventListener('click',stopReading);
 recapFiles.addEventListener('click',async()=>{
  const result=recap;
  const live=()=>result&&recap===result&&previewSelection&&!locked&&!readOnly&&current(epoch);
  if(!live()||saving||recapFiles.disabled)return;
  if(!window.confirm('Download this spoken recap as an unencrypted MP3? Anyone with the file can listen. Locking or deleting your journal will not remove it.'))return;
  stopReading();recapFiles.disabled=true;recapNote.textContent='Preparing the voice file…';
  try{
   // Every selection requests the same public pack, without account cookies.
   const response=await fetch('/assets/audio/reflect-phrases-v1.json',{
    credentials:'omit',referrerPolicy:'no-referrer',mode:'same-origin',redirect:'error',
    integrity:'sha256-RAdU8gn+Dt1u/AZti+ZhscqJ6nObp9+Ke67Whbsr+uw='
   });
   if(!response.ok)throw Error();
   const pack=await response.json();
   if(!live())return;
   if(saving){recapNote.textContent='Please wait for the review to finish, then try again.';return;}
   const parts=result.keys.map(k=>Uint8Array.from(window.atob(pack[k]),c=>c.charCodeAt(0)));
   await prepareReport('audio',null,{result,parts});
  }catch{
   if(live())recapNote.textContent='Voice file unavailable. Your recap is still here. Try again later.';
  }finally{if(live())recapFiles.disabled=false;}
 });
 function clearHighlights(){
  if(!stopSummary.hidden)stopReading();
  planTitle='';
  listenSummary.textContent='Listen to my summary';
  by('discard-highlights').textContent='Discard highlights';
  summaryStatus.textContent='';
  highlightBox.hidden=true;highlightText.value='';highlightNote.textContent='';
  by('highlights').hidden=readOnly;by('suggest-highlights').hidden=readOnly;
 }
 by('suggest-highlights').addEventListener('click',()=>{
  if(!previewSelection||locked||saving||readOnly||!current(epoch)||!highlightBox.hidden)return;
  if(!discardPlan())return;
  resetPlan();stopReading();
  highlightText.value=highlights(previewItems);
  highlightBox.hidden=false;by('suggest-highlights').hidden=true;
  highlightNote.textContent=highlightText.value?'Check the wording and dates. Nothing has been saved.':'No excerpts found. Write your own reflection below.';
  highlightText.focus();
 });
 by('discard-highlights').addEventListener('click',()=>{
  if(saving)return;
  clearHighlights();by('suggest-highlights').focus();
 });
 by('approve-highlights').addEventListener('click',()=>prepareReport('highlights'));
 function startReflection(text,question=''){
  if(!previewSelection||locked||readOnly||!current(epoch))return;
  if(uncertain){closeReport();status.textContent='Tap Save again to check the earlier attempt first.';return;}
  if(!discardPlan()||changes!==clean&&!window.confirm('Discard the unsaved changes in your previous draft?'))return;
  const newPlan=!!planTitle&&question===planTitle;
  const prompt=question||by(monthly?'monthly-prompt':'review-prompt').value;
  const reviewKind=question?'free':monthly?'monthly':'weekly';
  closeReport(false);resetEditor();
  resetFilters();applyFilters();
  if(newPlan)setProgress({type:'plan'});
  by('entry-kind').value=reviewKind;by('entry-title').value=prompt;
  by('entry-text').value=text;
  changes++;draftState();by('entry-text').focus();
  status.textContent=text?'Your words are in a new draft. Choose Save privately to keep them.':'Write in your own words. Save when you are ready.';
 }
 by('write-review').addEventListener('click',()=>{
  if(saving||story.pending())return;
  if(!highlightBox.hidden&&!window.confirm('Discard this open draft and start with a blank reflection?'))return;
  startReflection('');
 });
 function closeReport(focus=true){
  clearRecap();resetComparison();clearHighlights();stopReading();pages=[];index=0;
  by('review-position').textContent='';by('review-prompt').selectedIndex=0;by('monthly-prompt').selectedIndex=0;monthly=false;
  previewSelection=null;previewItems=[];
  selectedStatus.textContent='';selectedFormat.value='txt';
  report.replaceChildren();
  preview.hidden=true;
  shell.hidden=false;
  if(focus&&!locked)printButton.focus();
 }
 window.addEventListener('afterprint',()=>{if(previewSelection)closeReport();});
 by('back-library').addEventListener('click',()=>closeReport());
 by('lock-preview').addEventListener('click',()=>lock());
 window.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&previewSelection)closeReport();
  else if(event.key==='Escape'&&shell.dataset.focus==='on')focusMode(false);
 });
 async function prepareReport(output,range=null,audio=null){
  const recording=output==='audio';
  const exporting=output==='download',printing=output==='print';
  const adopting=output==='highlights';
  const recheck=printing||exporting||adopting||recording;
  const approved=adopting?highlightText.value:'';
  if(adopting&&(readOnly||highlightBox.hidden||!approved.trim()||approved.length>4000)){
   highlightNote.textContent='Use between 1 and 4,000 characters.';return;
  }
  if(locked||saving||(!range&&!chosen.size)||recheck!==!!previewSelection)return;
  const version=epoch,requested=previewSelection||new Map(chosen);
  if(range){resetFilters(range);applyFilters();requested.clear();}
  if(recheck)stopReading();
  const format=selectedFormat.value;
  if(exporting){
   if(!['txt','json'].includes(format))return;
   selectedStatus.textContent='';
   const count=requested.size+(requested.size===1?' selected entry':' selected entries');
   if(!window.confirm('Download '+count+' as an unencrypted '+format.toUpperCase()+' file? Anyone with the file can read it.'))return;
  }
  if(printing&&!window.confirm('Print '+requested.size+' saved reflection(s)? Anyone with the printout or PDF can read them.'))return;
  if(story.pending()){status.textContent='Finish or discard your recording first.';return;}
  saving=true;
  try{
   if(!await loadEntries()||!current(version)||(recheck&&previewSelection!==requested))return;
   if(range){
    if(period.value!==range||search.value||kindFilter.value!=='all'||chosen.size){
     status.textContent='Your filters changed. Choose entries to review.';return;
    }
    if(!visible.length){
     status.textContent=unreadable?'No readable entries for this period.':range==='all'?'Save a reflection to start your history.':range==='week'?'No entries in the last seven days.':'No entries yet this month.';
     return;
    }
    for(const item of visible){chosen.set(item.entryId,item.revision);requested.set(item.entryId,item.revision);}
    renderEntries();
   }
   const items=visible.filter(item=>requested.get(item.entryId)===item.revision);
   const changed=recheck&&items.some((item,i)=>{
    const prior=previewItems[i];
    return !prior||JSON.stringify(item.progress)!==JSON.stringify(prior.progress)||['entryId','revision','date','title','kind','text'].some(field=>prior[field]!==item[field]);
   });
   if(changed||items.length!==requested.size||chosen.size!==requested.size||items.some(item=>!chosen.has(item.entryId))){
    closeReport();
    status.textContent=adopting?'Your selection changed. Reopen your reflections to make new highlights.':'Your selection changed. Review the entries before printing or downloading.';
    return;
   }
   if(recording){
    if(readOnly||recap!==audio.result){closeReport();return;}
    try{
     downloadFile(new Blob(audio.parts,{type:'audio/mpeg'}),'kindelora-reflect.mp3');
     recapNote.textContent='Download requested. Keep your MP3 somewhere private.';
    }catch{recapNote.textContent='Your browser could not download the file. Try again.';}
    return;
   }
   if(adopting){
    if(readOnly){closeReport();return;}
    if(approved!==highlightText.value){highlightNote.textContent='Your words changed. Review and approve them again.';return;}
    startReflection(approved.trim(),planTitle);return;
   }
   if(exporting){
    downloadEntries(previewItems.slice().reverse(),format,true);
    selectedStatus.textContent='Download requested. Keep your copy private.';
    return;
   }
   if(printing){
    window.print();
    return;
   }
   monthly=['month','previous'].includes(period.value);
   by('monthly-label').hidden=by('monthly-prompt').hidden=!monthly;
   by('weekly-label').hidden=by('review-prompt').hidden=monthly;
   by('write-review').textContent=monthly?'Start a monthly reflection':'Start a weekly reflection';
   const heading=document.createElement('h1');
   heading.textContent='KINDELORA REFLECT · Private reflections';
   const summary=document.createElement('p');
   summary.textContent=items.length+(items.length===1?' reflection':' reflections')+' · '+
    (items.at(-1).date===items[0].date?items[0].date:items.at(-1).date+' – '+items[0].date);
   const days=new Set(items.map(item=>item.date)).size;
   const counts=new Map();
   for(const item of items)counts.set(item.kind,(counts.get(item.kind)||0)+1);
   const breakdown=document.createElement('p');
   breakdown.textContent=days+(days===1?' day':' days')+' · '+[...counts].map(([kind,n])=>types[kind]+' ('+n+')').join(' · ');
   report.replaceChildren(heading,summary,breakdown);
   clearRecap();resetComparison();clearHighlights();previewItems=items.slice();
   for(const item of items.reverse()){
    const title=document.createElement('h2'),words=document.createElement('p');
    title.textContent=item.date+' · '+(item.title||'Private reflection');
    words.textContent=item.text;
    report.append(title,words);
    pages.push([title,words]);
   }
   previewSelection=requested;showPage(0);
   shell.hidden=true;
   preview.hidden=false;
   by('back-library').focus();
   if(output==='history'&&!readOnly){saving=false;openHistory();}
  }catch{
   if(current(version)){
    closeReport();
    status.textContent='The report could not be prepared. Check your connection and try again.';
   }
  }finally{
   if(version===epoch){
    saving=false;
    if(printing&&previewSelection===requested)closeReport();
   }
  }
 }
 printButton.addEventListener('click',()=>prepareReport('preview'));
 by('confirm-print').addEventListener('click',()=>prepareReport('print'));
 by('download-selected').addEventListener('click',()=>prepareReport('download'));
 // A normal app switch can skip freeze/resume entirely. Invalidate pending
 // responses immediately and keep controls hidden until identity is checked.
 function suspend(message='Journal locked when the page was hidden.'){
  disconnected=true;
  lock(message);
  setup.hidden=unlock.hidden=retry.hidden=true;
 }
 retry.addEventListener('click',()=>{if(!retry.hidden&&locked)init();});
 // Some installed browsers freeze a page without navigating. Discard private
 // state synchronously and require fresh server access before resuming.
 document.addEventListener('freeze',()=>{
  suspend('Journal locked while the app was paused.');
 });
 document.addEventListener('resume',reconnect);
 window.addEventListener('focus',reconnect);
 window.addEventListener('offline',disconnect);
 window.addEventListener('online',reconnect);
 window.addEventListener('pageshow',event=>{
  if(event.persisted){
   suspend();
   reconnect();
  }
 });
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
   if(!disconnected)suspend();
  }else reconnect();
 });
 window.addEventListener('pagehide',()=>suspend('Private journal closed.'));
 // This editor is restricted to synthetic preview hosts. No cloud recognition,
 // pack installation, audio upload, storage or independent save path.
 function mountStory(){
  const panel=by('story'), get=name=>by('story-'+name);
  const consent=get('consent'),start=get('start'),stop=get('stop'),discard=get('discard');
  const review=get('review'),audio=get('audio'),words=get('text'),note=get('status');
  const listen=get('listen'),add=get('add');
  const host=window.location?.origin||'';
  const previewHost=/^https:\/\/[a-f0-9]{8}\.kindelora\.pages\.dev$/.test(host);
  function microphoneAllowed(){
   try{
    const policy=document.permissionsPolicy||document.featurePolicy;
    return policy?.allowsFeature?.('microphone')===true;
   }catch{return false;}
  }
  const preview=previewHost&&microphoneAllowed();
  // Capability checks never open a stream, install a language pack or start recognition.
  async function localEngine(){
   const unsupported='On-device English transcription is unavailable here. You can still type your entry.';
   if(!window.MediaRecorder||!window.navigator?.mediaDevices?.getUserMedia)
    return {message:'This browser cannot record audio here. You can still type your entry.'};
   const Recognition=[window.SpeechRecognition,window.webkitSpeechRecognition]
    .find(R=>typeof R==='function'&&typeof R.available==='function');
   if(!Recognition)return {message:unsupported};
   const rec=new Recognition();
   if(!('processLocally' in rec))return {message:unsupported};
   rec.processLocally=true;
   if(rec.processLocally!==true)return {message:unsupported};
   let missing=false,downloading=false;
   for(const lang of ['en-ZA','en-US','en-GB']){
    let state;
    try{state=await Recognition.available({langs:[lang],processLocally:true});}
    catch{continue;}
    if(state==='available'){
     rec.lang=lang;rec.continuous=true;rec.interimResults=false;
     return {rec};
    }
    missing ||= state==='downloadable';
    downloading ||= state==='downloading';
   }
   if(downloading)return {message:'An English speech pack is downloading. Check again when it finishes.'};
   if(missing)return {message:'On-device English transcription is unavailable until an English speech pack is installed. Nothing was downloaded by REFLECT.'};
   return {message:unsupported};
  }
  const check=get('check'),result=get('result');
  get('support').hidden=!previewHost;
  check.addEventListener('click',async()=>{
   if(!previewHost||check.disabled)return;
   check.disabled=true;result.textContent='Checking this browser…';
   try{
    const {rec,message}=await localEngine();
    result.textContent=rec
     ?'On-device English ('+rec.lang+') is available. '+(preview
       ?'This preview permits a microphone request. Recording still needs your consent and a test account.'
       :'Microphone access is closed for this preview.')
     :message;
   }catch{result.textContent='Could not verify on-device speech. You can still type your entry.';}
   finally{check.disabled=false;}
  });
  let take=null,approvedAt=null;
  const writable=()=>preview&&!!key&&!locked&&!readOnly&&!saving&&current(epoch);
  const active=t=>take===t&&t.version===epoch&&writable();
  function release(t){
   window.clearTimeout(t.timer);
   try{t.recognition?.abort();}catch{}
   try{if(t.recorder?.state==='recording')t.recorder.stop();}catch{}
   t.stream?.getTracks().forEach(track=>track.stop());
   t.chunks.length=0;
   t.stream=t.recorder=t.recognition=null;
  }
  function clear(message=''){
   const t=take;
   take=null;
   if(t){
    release(t);
    stopReading();
    audio.pause();audio.removeAttribute('src');audio.load();
    if(t.url)URL.revokeObjectURL(t.url);
   }
   consent.checked=false;consent.disabled=false;
   start.disabled=true;stop.hidden=discard.hidden=review.hidden=true;
   words.value='';note.textContent=message;
   listen.textContent='Read my words aloud';
  }
  function failure(t,message){
   if(take===t)clear(message||'Recording stopped. You can try again or keep writing.');
  }
  function finish(t){
   if(!active(t)||!t.audioDone||!t.textDone||t.ready)return;
   t.ready=true;
   if(!t.chunks.length)return failure(t);
   try{
    const clip=new Blob(t.chunks,{type:t.recorder.mimeType});
    release(t);
    t.url=URL.createObjectURL(clip);
    audio.src=t.url;
    review.hidden=false;
    listen.disabled=!localVoice();
    note.textContent=words.value?'Check the transcript against your recording.':'No words detected. Listen back and type your words.';
    words.focus();
   }catch{failure(t);}
  }
  function end(t){
   if(take===t&&!active(t))return failure(t);
   if(!active(t)||t.ending)return;
   t.ending=true;stop.hidden=true;
   note.textContent='Preparing your recording…';
   window.clearTimeout(t.timer);
   t.timer=window.setTimeout(()=>failure(t),8000);
   try{
    if(!t.textDone)t.recognition.stop();
    if(t.recorder.state==='recording')t.recorder.stop();
   }catch{failure(t);}
   t.stream?.getTracks().forEach(track=>track.stop());
   t.stream=null;
   finish(t);
  }
  consent.addEventListener('change',()=>{start.disabled=!consent.checked||!!take;});
  discard.addEventListener('click',()=>clear('Take discarded.'));
  stop.addEventListener('click',()=>{if(take)end(take);});
  panel.addEventListener('toggle',()=>{if(!panel.open)clear();});
  start.addEventListener('click',async()=>{
   if(!writable()||!consent.checked||take||uncertain)return;
   stopReading();
   const t=take={version:epoch,chunks:[],bytes:0};
   start.disabled=consent.disabled=true;discard.hidden=false;
   note.textContent='Checking on-device speech support…';
   try{
    const {rec,message}=await localEngine();
    if(!rec)return failure(t,message);
    t.recognition=rec;
    if(!active(t))return failure(t);
    const vault=await readPrivate('vault');
    if(!active(t))return failure(t);
    if(!vault.available||vault.readOnly!==false||vault.vaultId!==vaultId)return lock('Journal access changed.');
    note.textContent='Allow microphone access to start.';
    const stream=await window.navigator.mediaDevices.getUserMedia({audio:true,video:false});
    if(!active(t)){stream.getTracks().forEach(track=>track.stop());return failure(t);}
    t.stream=stream;
    const track=stream.getAudioTracks()[0];
    const recorder=t.recorder=new window.MediaRecorder(stream);
    recorder.ondataavailable=e=>{
     if(!active(t)||t.ready||!e.data.size)return;
     t.bytes+=e.data.size;
     if(t.bytes>4000000)return failure(t,'Recording too large. Try a shorter take.');
     t.chunks.push(e.data);
    };
    recorder.onerror=()=>{if(!t.ready)failure(t);};
    recorder.onstop=()=>{if(active(t)){t.audioDone=true;end(t);finish(t);}};
    rec.onresult=e=>{
     if(!active(t)||t.textDone)return;
     const text=Array.from(e.results).filter(r=>r.isFinal).map(r=>r[0].transcript.trim()).join(' ');
     if(text.length>20000)return failure(t,'Try a shorter take.');
     words.value=text;
    };
    rec.onerror=e=>{if(!t.textDone&&e.error!=='no-speech')failure(t);};
    rec.onend=()=>{if(active(t)){t.textDone=true;end(t);finish(t);}};
    track.onended=()=>{if(active(t)&&!t.ending)failure(t);};
    recorder.start(1000);
    if(rec.processLocally!==true)return failure(t);
    rec.start(track);
    t.timer=window.setTimeout(()=>end(t),60000);
    stop.hidden=false;note.textContent='Recording. Stop when you’re ready.';
   }catch{failure(t,'Could not start private recording. Check microphone access or keep writing.');}
  });
  function silence(){
   stopReading();listen.textContent='Read my words aloud';
  }
  words.addEventListener('input',silence);
  audio.addEventListener('play',silence);
  listen.addEventListener('click',()=>{
   const t=take,voice=localVoice();
   if(!t?.ready||!active(t)||!voice||!words.value.trim())return;
   if(speaking)return silence();
   audio.pause();silence();
   const run=speechRun;
   try{
    const utterance=new window.SpeechSynthesisUtterance(words.value);
    utterance.voice=voice;utterance.lang=voice.lang;
    utterance.onend=utterance.onerror=()=>{if(run===speechRun)silence();};
    speaking=true;listen.textContent='Stop reading';
    window.speechSynthesis.speak(utterance);
   }catch{silence();}
  });
  add.addEventListener('click',()=>{
   if(!take?.ready||!active(take)||!words.value.trim())return;
   const body=by('entry-text'),next=body.value+(body.value?'\n\n':'')+words.value;
   if(next.length>20000||enc.encode(serialiseDraft(by('entry-title').value.trim(),next)).length>maxBytes){
    note.textContent='Your draft is too long. Shorten the transcript before adding it.';return;
   }
   body.value=next;changes++;approvedAt=changes;draftState();clear();panel.open=false;body.focus();
  });
  return {approved(){
   if(approvedAt===null||changes===approvedAt)return true;
   if(!window.confirm('Your draft changed after voice approval. Approve these edited words for private saving?'))return false;
   approvedAt=changes;return true;
  },reset(){approvedAt=null;clear();panel.open=false;},sync(){
   panel.hidden=!preview||readOnly||!key;
   if(panel.hidden)clear();
  },pending:()=>!!take};
 }
 const story=mountStory();
 if(document.hidden)suspend();else init();
})();
