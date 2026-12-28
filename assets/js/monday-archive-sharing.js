(()=>{'use strict';
const d=document,n=navigator,section=d.getElementById('weekly-message');if(!section)return;
const allowed=['mm-2026-12-21','mm-2026-12-07','mm-2026-11-16']; // Must match protected reader; enforced by static release check.
const requested=new URLSearchParams(location.search).get('edition'),edition=allowed.includes(requested)?requested:allowed[0];
const url='https://kindelora.pages.dev/motivational-monday.html?edition='+edition+'#weekly-message',title='KINDELORA Motivational Monday';
const status=d.getElementById('archive-monday-share-status');
for(const [kind,href] of [['whatsapp','https://wa.me/?text='+encodeURIComponent(title+'\n'+url)],['facebook','https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(url)]]){const a=section.querySelector('[data-archive-share="'+kind+'"]');if(a){a.href=href;a.hidden=false;}}
const share=d.getElementById('archive-monday-share'),copy=d.getElementById('archive-monday-copy');
if(share&&typeof n.share==='function'){share.hidden=false;share.addEventListener('click',async()=>{try{await n.share({title,url});status.textContent='Reflection link shared.';}catch(e){if(e.name!=='AbortError')status.textContent='Sharing unavailable. Try WhatsApp or Facebook.';}});}
if(copy&&typeof n.clipboard?.writeText==='function'){copy.hidden=false;copy.addEventListener('click',async()=>{try{await n.clipboard.writeText(url);status.textContent='Reflection link copied.';}catch{status.textContent='Copy unavailable. Try WhatsApp or Facebook.';}});}
})();