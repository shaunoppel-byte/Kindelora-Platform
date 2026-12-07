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
  'mm-2026-12-07':{title:"The Greatest Gifts Don't Come Wrapped",date:'2026-12-07',label:'Monday, 7 December 2026',deck:'A little reflection on what truly matters.',preview:'This Christmas season, remember the gift of being present for the people who matter, including yourself.'},
  'mm-2026-11-16':{title:"You Don't Have to Have It All Figured Out",date:'2026-11-16',label:'Monday, 16 November 2026',deck:'A fresh perspective on taking the next step.',preview:'You do not need to have every answer before moving forward.'}
 });
 const requested=new URLSearchParams(location.search).get('edition');
 const edition=Object.hasOwn(editions,requested)?requested:'mm-2026-12-07';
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
 const clear=()=>{target.replaceChildren();audio.pause();audio.removeAttribute('src');audio.load();player.hidden=true;};
 const message=(value)=>{clear();const p=document.createElement('p');p.textContent=value;target.append(p);};
 const fetchPrivate=async(url)=>fetch(url,{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'}});
 let loading=false;
 async function load(){
  if(loading)return;
  loading=true;if(retry){retry.hidden=true;retry.disabled=true;}
  status.textContent='Checking secure reflection access…';
  try{
   const r=await fetchPrivate(endpoint);
   if(r.status===401){message('Sign in to your verified KINDELORA PLUS account to access the full reflection.');status.textContent='Sign-in required.';return;}
   if(r.status===403){message('This reflection is reserved for active KINDELORA PLUS members. Explore membership to learn more.');status.textContent='PLUS membership required.';return;}
   if(r.status===404){message('This reflection has not been securely published yet. Please check back soon.');status.textContent='Edition awaiting release.';if(retry)retry.hidden=false;return;}
   if(!r.ok){message('The reflection is temporarily unavailable. Please retry, or return to your PLUS benefits.');status.textContent='Secure reflection access unavailable.';if(retry)retry.hidden=false;return;}
   const data=await r.json();
   if(data?.edition_id!==edition)throw Error('Edition mismatch');
   const paragraphs=Array.isArray(data?.content?.paragraphs)?data.content.paragraphs:Array.isArray(data?.paragraphs)?data.paragraphs:null;
   if(!paragraphs||!paragraphs.length||!paragraphs.every(p=>typeof p==='string'))throw Error('Invalid edition');
   clear();
   for(const value of paragraphs){const p=document.createElement('p');p.textContent=value;target.append(p);}
   status.textContent='Verified PLUS reflection loaded.';
   // Text is independently useful. Do not display a broken player when a
   // narration has not yet been published or its availability is uncertain.
   try{
    const availability=await fetch(endpoint+'?format=audio',{method:'HEAD',credentials:'same-origin',cache:'no-store',redirect:'error'});
    if(availability.status===200&&availability.headers.get('content-type')?.startsWith('audio/mpeg')){
     audio.src=endpoint+'?format=audio';
     player.hidden=false;
     status.textContent='Verified PLUS reflection and narration available.';
    }else{
     status.textContent='Verified PLUS reflection loaded. Narration is not currently available.';
     if(retry)retry.hidden=false;
    }
   }catch{
    status.textContent='Verified PLUS reflection loaded. Narration is not currently available.';
    if(retry)retry.hidden=false;
   }
  }catch{message('The reflection could not be loaded securely. Please try again later.');status.textContent='Secure reflection access unavailable.';if(retry)retry.hidden=false;}
  finally{loading=false;if(retry)retry.disabled=false;}
 }
 retry?.addEventListener('click',load);
 load();
})();
