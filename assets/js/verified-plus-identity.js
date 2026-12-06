// Display-only membership identity. The authenticated server remains the sole source of truth.
(()=>{
'use strict';
const container=document.querySelector('.member-shell')||document.body;
const player=location.pathname==='/wellbeing/private-player.html'||location.pathname==='/wellbeing/private-player';
const host=player?document.querySelector('main'):container;
if(!host||document.getElementById('kc-plus-identity'))return;
const strip=document.createElement('div');strip.id='kc-plus-identity';strip.className='kc-plus-identity'+(player?' kc-plus-player':'');strip.hidden=true;
const link=document.createElement('a');link.href='/member-welcome.html#membership-state';link.setAttribute('aria-label','View your KINDELORA PLUS membership');
const ns='http://www.w3.org/2000/svg',crown=document.createElementNS(ns,'svg');crown.setAttribute('viewBox','0 0 24 24');crown.setAttribute('aria-hidden','true');crown.setAttribute('class','kc-plus-crown');
for(const d of ['M3 7l4.5 4.5L12 4l4.5 7.5L21 7l-2 12H5z','M5 16h14']){const p=document.createElementNS(ns,'path');p.setAttribute('d',d);crown.append(p);}
const word=document.createElement('span');word.className='kc-plus-wordmark';
const state=document.createElement('span');state.className='kc-plus-state';const dot=document.createElement('span');dot.className='kc-plus-dot';dot.setAttribute('aria-hidden','true');const label=document.createElement('span');state.append(dot,label);
const arrow=document.createElement('span');arrow.className='kc-plus-arrow';arrow.setAttribute('aria-hidden','true');arrow.textContent='›';
link.append(crown,word,state,arrow);strip.append(link);
const anchor=player?host.firstChild:[...host.children].find(e=>!e.matches('a.skip-link,a.kindelora-skip-link,a.wb-skip'));
host.insertBefore(strip,anchor||null);
let generation=0,controller=null,refreshTimer=null,stopped=false;
const clear=()=>{strip.hidden=true;word.textContent='';label.textContent='';for(const el of [document.body,document.documentElement]){el.classList.remove('kc-plus-visible');el.style.removeProperty('--kc-plus-height');}};
const measure=()=>{if(!strip.hidden&&!player){const h=Math.ceil(strip.getBoundingClientRect().height);for(const el of [document.body,document.documentElement]){el.classList.add('kc-plus-visible');el.style.setProperty('--kc-plus-height',h+'px');}}};
if('ResizeObserver'in window)new ResizeObserver(measure).observe(strip);
function invalidate(){generation++;controller?.abort();clearTimeout(refreshTimer);clear();}
async function refresh(){
 if(stopped||document.hidden)return;
 const seq=++generation;controller?.abort();clearTimeout(refreshTimer);controller=new AbortController();const current=controller,timeout=setTimeout(()=>current.abort(),8000);
 try{
  const r=await fetch('/api/plus/subscription',{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'},signal:current.signal});
  const data=r.ok&&r.status===200?await r.json():null;
  if(seq!==generation||document.hidden||stopped)return;
  if(data?.active!==true||!['active','verified_live_trial'].includes(data.reason)){clear();return;}
  word.textContent=data.reason==='verified_live_trial'?'KINDELORA PLUS TRIAL':'KINDELORA PLUS MEMBER';
  label.textContent=data.reason==='verified_live_trial'?'Trial active':'Active';
  strip.hidden=false;measure();
 }catch{if(seq===generation)clear();}
 finally{clearTimeout(timeout);if(seq===generation&&!document.hidden&&!stopped&&!strip.hidden)refreshTimer=setTimeout(refresh,120000);}
}
for(const id of ['signout','logout'])document.getElementById(id)?.addEventListener('click',()=>{stopped=true;invalidate();},{capture:true});
window.addEventListener('pagehide',invalidate);window.addEventListener('pageshow',event=>{if(event.persisted){stopped=false;refresh();}});
document.addEventListener('visibilitychange',()=>document.hidden?invalidate():refresh());
window.addEventListener('offline',invalidate);window.addEventListener('online',refresh);
refresh();
})();
