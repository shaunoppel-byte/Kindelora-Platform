// Website and installed PWA share this same-origin reader. No premium content in static HTML.
(()=>{
 const target=document.getElementById('message-text');
 const status=document.getElementById('status');
 const player=document.getElementById('monday-player');
 const retry=document.getElementById('monday-retry');
 const audio=document.getElementById('narration-audio');
 if(!target||!status||!player||!audio)return;
 // Public metadata only. Each edition's full text/audio is independently gated by the server.
 const editions=Object.freeze({
  'mm-2026-12-21':{title:'It’s Time to Just Be…',date:'2026-12-21',label:'Monday, 21 December 2026',deck:'Special festive season edition',preview:'Make time to rest, reconnect and enjoy what truly matters.'},
  'mm-2026-12-07':{title:"The Greatest Gifts Don't Come Wrapped",date:'2026-12-07',label:'Monday, 7 December 2026',deck:'A little reflection on what truly matters.',preview:'This Christmas season, remember the gift of being present for the people who matter, including yourself.'},
  'mm-2026-11-16':{title:"You Don't Have to Have It All Figured Out",date:'2026-11-16',label:'Monday, 16 November 2026',deck:'A fresh perspective on taking the next step.',preview:'You do not need to have every answer before moving forward.'}
 });
 const requested=new URLSearchParams(location.search).get('edition');
 const edition=Object.hasOwn(editions,requested)?requested:'mm-2026-12-21';
 const metadata=editions[edition];
 const heading=document.getElementById('weekly-title');
 const deck=document.getElementById('edition-deck');
 const preview=document.getElementById('edition-preview');
 const date=document.querySelector('#edition-date time');
 if(heading)heading.textContent=metadata.title;
 if(deck)deck.textContent=metadata.deck;
 if(preview)preview.textContent=metadata.preview;
 if(date){date.dateTime=metadata.date;date.textContent=metadata.label;}
 const endpoint='/api/member/monday/'+edition;
 const layout=target.closest('.layout'),fav=document.getElementById('monday-favourite'),share=document.getElementById('monday-share'),clearSaved=document.getElementById('monday-clear-saved');
 let accountKey=null,loaded=false,generation=0,passExpiryTimer=null;
 const cards=[...document.querySelectorAll('[data-monday-state]')];
 for(const card of cards)if(card.dataset.mondayState===edition)card.closest('a')?.setAttribute('aria-current','true');
 function readSaved(key){try{const value=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(value)?value.filter(id=>typeof id==='string'&&Object.hasOwn(editions,id)):[];}catch{return [];}}
 async function verifiedKey(){
  const response=await fetch('/api/member/entitlement',{credentials:'same-origin',cache:'no-store',redirect:'error'});
  if(!response.ok)return null;
  const d=await response.json();
  if(d.authenticated!==true||d.plus!==true||typeof d.memberId!=='string'||!d.memberId)return null;
  if(d.reason==='complimentary_trial'){if(passExpiryTimer!==null)clearTimeout(passExpiryTimer);if(!Number.isSafeInteger(d.expiresAtMs)||d.expiresAtMs<=Date.now()){resetPrivate();return null;}passExpiryTimer=setTimeout(()=>{resetPrivate();status.textContent='Your complimentary pass has ended.';},d.expiresAtMs-Date.now());}
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('kin-monday-device-v1:'+d.memberId));
  return 'kin-monday-device-v1:'+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 }
 function renderSaved(){
  const saved=accountKey?readSaved(accountKey):[];
  if(fav){fav.hidden=!loaded||!accountKey;fav.setAttribute('aria-pressed',String(saved.includes(edition)));fav.textContent=saved.includes(edition)?'♥ Saved on this device':'♡ Save on this device';}
  if(clearSaved)clearSaved.hidden=!accountKey||saved.length===0;
  for(const card of cards){const parent=card.closest('a');parent?.querySelector('.monday-saved-label')?.remove();if(saved.includes(card.dataset.mondayState)){const mark=document.createElement('span');mark.className='monday-saved-label';mark.textContent='♥ Saved on this device';parent?.append(mark);}}
 }
 async function refreshSaved(seq){try{const key=await verifiedKey();if(seq!==generation||document.hidden||!loaded)return;accountKey=key;renderSaved();}catch{if(seq===generation){accountKey=null;renderSaved();}}}
 async function changeSaved(clearAll=false){
  if(!loaded||!accountKey)return;
  const seq=generation,key=accountKey;
  try{
   if(await verifiedKey()!==key||seq!==generation||document.hidden){if(seq===generation){accountKey=null;renderSaved();}return;}
   if(clearAll)localStorage.removeItem(key);
   else{const saved=readSaved(key);localStorage.setItem(key,JSON.stringify(saved.includes(edition)?saved.filter(x=>x!==edition):[...saved,edition]));}
   renderSaved();
  }catch{status.textContent='Device favourites could not be updated.';}
 }
 fav?.addEventListener('click',()=>changeSaved());
 clearSaved?.addEventListener('click',()=>changeSaved(true));
 share?.addEventListener('click',async()=>{
  if(!loaded||document.hidden)return;
  const url=new URL('/motivational-monday.html',location.origin);url.searchParams.set('edition',edition);url.hash='weekly-message';
  try{if(navigator.share)await navigator.share({title:metadata.title,url:url.href});else{await navigator.clipboard.writeText(url.href);status.textContent='Reflection link copied.';}}catch{}
 });
 function resetPrivate(){if(passExpiryTimer!==null){clearTimeout(passExpiryTimer);passExpiryTimer=null;}
  generation++;loaded=false;accountKey=null;renderSaved();if(share)share.hidden=true;layout?.classList.remove('monday-reading');clear();
 }
 function renderParagraphs(paragraphs){
  let signature=null;
  for(const value of paragraphs){
   if((/^With kindness(?:,|$)/i.test(value)||/— Founder & Owner$/i.test(value))&&!signature){signature=document.createElement('div');signature.className='monday-signature';target.append(signature);}
   const isQuote=/^[“"].+[”"]$/s.test(value.trim());
   const p=document.createElement(isQuote?'blockquote':'p');p.textContent=value;
   if(isQuote)p.className='monday-quote';
   else if(/Carpe Diem!?$/i.test(value.trim()))p.className='monday-closing';
   (signature||target).append(p);
  }
 }
 const clearAudio=()=>{player.hidden=true;audio.pause();audio.removeAttribute('src');audio.load();};
 const clear=()=>{target.replaceChildren();clearAudio();};
 // Ignore late media events after sign-out, tab suspension or source removal.
 const currentAudio=()=>loaded&&!document.hidden&&navigator.onLine!==false&&!player.hidden&&audio.getAttribute('src')===endpoint+'?format=audio';
 for(const [event,copy] of [['playing','Narration playing.'],['ended','Narration complete.'],['loadedmetadata','Narration ready. Tap Play to listen.'],['waiting','Narration buffering…']]){
  audio.addEventListener(event,()=>{if(currentAudio())status.textContent=copy;});
 }
 audio.addEventListener('stalled',()=>{if(currentAudio()){status.textContent='Narration connection interrupted. You can retry if playback does not resume.';if(retry)retry.hidden=false;}});
 audio.addEventListener('error',()=>{
  if(!currentAudio()||!audio.error)return;
  clearAudio();
  status.textContent='Narration is temporarily unavailable. You can still read the reflection.';
  if(retry)retry.hidden=false;
 });
 const message=(value)=>{clear();const p=document.createElement('p');p.textContent=value;target.append(p);};
 const fetchPrivate=async(url)=>fetch(url,{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'}});
 let loading=false;
 async function load(){
  if(loading||document.hidden||navigator.onLine===false)return;
  resetPrivate();loading=true;const seq=++generation;if(retry){retry.hidden=true;retry.disabled=true;}
  status.textContent='Checking secure reflection access…';
  try{
   const r=await fetchPrivate(endpoint);if(seq!==generation||document.hidden)return;
   if(r.status===401){message('Sign in to your verified KINDELORA PLUS account to access the full reflection.');status.textContent='Sign-in required.';return;}
   if(r.status===403){message('This reflection is reserved for active KINDELORA PLUS members. Explore membership to learn more.');status.textContent='PLUS membership required.';return;}
   if(r.status===404){message('This reflection has not been securely published yet. Please check back soon.');status.textContent='Edition awaiting release.';if(retry)retry.hidden=false;return;}
   if(!r.ok){message('The reflection is temporarily unavailable. Please retry, or return to your PLUS benefits.');status.textContent='Secure reflection access unavailable.';if(retry)retry.hidden=false;return;}
   const data=await r.json();if(seq!==generation||document.hidden)return;
   if(data?.edition_id!==edition)throw Error('Edition mismatch');
   const paragraphs=Array.isArray(data?.content?.paragraphs)?data.content.paragraphs:Array.isArray(data?.paragraphs)?data.paragraphs:null;
   if(!paragraphs||!paragraphs.length||!paragraphs.every(p=>typeof p==='string'))throw Error('Invalid edition');
   clear();
   renderParagraphs(paragraphs);loaded=true;layout?.classList.add('monday-reading');if(share)share.hidden=false;const label=cards.find(x=>x.dataset.mondayState===edition);if(label)label.textContent='Available to read';void refreshSaved(seq);
   status.textContent='Verified PLUS reflection loaded.';
   // Text is independently useful. Do not display a broken player when a
   // narration has not yet been published or its availability is uncertain.
   try{
    const availability=await fetch(endpoint+'?format=audio',{method:'HEAD',credentials:'same-origin',cache:'no-store',redirect:'error'});
    if(seq!==generation||document.hidden)return;
    if(availability.status===200&&availability.headers.get('content-type')?.startsWith('audio/mpeg')){
     player.hidden=false;
     audio.src=endpoint+'?format=audio';
     status.textContent='Verified PLUS reflection and narration available.';
    }else{
     if(edition==='mm-2026-12-21'&&availability.status===404){status.textContent='Verified PLUS reflection loaded. Narration coming later.';}
     else{status.textContent='Verified PLUS reflection loaded. Narration is not currently available.';if(retry)retry.hidden=false;}
    }
   }catch{
    if(seq!==generation||document.hidden)return;
    status.textContent='Verified PLUS reflection loaded. Narration is not currently available.';
    if(retry)retry.hidden=false;
   }
  }catch{if(seq!==generation||document.hidden)return;message('The reflection could not be loaded securely. Please try again later.');status.textContent='Secure reflection access unavailable.';if(retry)retry.hidden=false;}
  finally{loading=false;if(retry)retry.disabled=false;if(seq!==generation&&!document.hidden&&navigator.onLine!==false)load();}
 }
 retry?.addEventListener('click',load);
 window.addEventListener('pagehide',resetPrivate);
 window.addEventListener('pageshow',e=>{if(e.persisted)load();});
 document.addEventListener('visibilitychange',()=>document.hidden?resetPrivate():load());
 window.addEventListener('offline',resetPrivate);window.addEventListener('online',load);
 load();
})();
