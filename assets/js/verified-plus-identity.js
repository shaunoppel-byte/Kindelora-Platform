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
const svgNode=(name,attrs)=>{const node=document.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);return node;};
const defs=svgNode('defs',{}),gold=svgNode('linearGradient',{id:'kc-plus-crown-metal',x1:'0%',y1:'0%',x2:'90%',y2:'100%'});
for(const [offset,color] of [['0%','#fff0bc'],['40%','#d2a153'],['65%','#ffe4a3'],['100%','#b28040']])gold.append(svgNode('stop',{offset,'stop-color':color}));
defs.append(gold);crown.append(defs,svgNode('path',{d:'M3 7l4.5 4.5L12 4l4.5 7.5L21 7l-2 12H5z',class:'kc-gold-fill'}),svgNode('path',{d:'M5 16h14'}));
const medallion=document.createElement('span');medallion.className='kc-plus-medallion';medallion.append(crown);
const copy=document.createElement('span');copy.className='kc-plus-copy';
const word=document.createElement('span');word.className='kc-plus-wordmark';
const brand=document.createElement('span');brand.className='kc-plus-brand';brand.textContent='KINDELORA';
const tier=document.createElement('span');tier.className='kc-plus-tier';word.append(brand,document.createTextNode(' '),tier);
const state=document.createElement('span');state.className='kc-plus-state';const dot=document.createElement('span');dot.className='kc-plus-dot';dot.setAttribute('aria-hidden','true');const label=document.createElement('span');state.append(dot,label);
const arrow=document.createElement('span');arrow.className='kc-plus-arrow';arrow.setAttribute('aria-hidden','true');arrow.textContent='›';
copy.append(word,state);link.append(medallion,copy,arrow);strip.append(link);
const anchor=player?host.firstChild:[...host.children].find(e=>!e.matches('a.skip-link,a.kindelora-skip-link,a.wb-skip'));
host.insertBefore(strip,anchor||null);
let generation=0,controller=null,refreshTimer=null,stopped=false;
const benefits=document.getElementById('plus-member-benefits'),benefitsLink=document.getElementById('member-plus-benefits-link');
const personalise=active=>{
 if(benefits)benefits.hidden=!active;
 if(benefitsLink){
  if(active){
   if(benefitsLink.dataset.verifiedMember!=='true'){
    const icon=svgNode('svg',{viewBox:'0 0 24 24',class:'kc-benefit-icon','aria-hidden':'true'});
    icon.append(svgNode('path',{d:'M3 7l4.5 4.5L12 4l4.5 7.5L21 7l-2 12H5z M5 16h14'}));
    const chevron=svgNode('svg',{viewBox:'0 0 24 24',class:'kc-benefit-icon kc-benefit-arrow','aria-hidden':'true'});
    chevron.append(svgNode('path',{d:'M9 5l7 7-7 7'}));
    benefitsLink.replaceChildren(icon,document.createTextNode('Explore My PLUS Benefits'),chevron);
   }
  }else benefitsLink.textContent='Discover KINDELORA PLUS';
  benefitsLink.href=active?'#plus-member-benefits':'/plus-checkout.html';
  if(active)benefitsLink.dataset.verifiedMember='true';else delete benefitsLink.dataset.verifiedMember;
 }
};
const clear=()=>{strip.hidden=true;delete strip.dataset.verifiedReason;tier.textContent='';label.textContent='';personalise(false);for(const el of [document.body,document.documentElement]){el.classList.remove('kc-plus-visible');el.style.removeProperty('--kc-plus-height');}};
const measure=()=>{if(!strip.hidden&&!player){const h=Math.ceil(strip.getBoundingClientRect().height);for(const el of [document.body,document.documentElement]){el.classList.add('kc-plus-visible');el.style.setProperty('--kc-plus-height',h+'px');}}};
if('ResizeObserver'in window)new ResizeObserver(measure).observe(strip);
function invalidate(){generation++;controller?.abort();clearTimeout(refreshTimer);clear();}
async function refresh(){
 if(stopped||document.hidden)return;
 const seq=++generation;controller?.abort();clearTimeout(refreshTimer);controller=new AbortController();let passRefreshDelay=120000;const current=controller,timeout=setTimeout(()=>current.abort(),8000);
 try{
  const r=await fetch('/api/plus/subscription',{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'},signal:current.signal});
  const data=r.ok&&r.status===200?await r.json():null;
  if(seq!==generation||document.hidden||stopped)return;
  if(data?.active!==true||!['active','verified_live_trial','complimentary_trial'].includes(data.reason)){clear();return;}
  const pass=data.reason==='complimentary_trial';
  if(pass&&(!Number.isSafeInteger(data.expiresAtMs)||data.expiresAtMs<=Date.now())){clear();return;}
  if(pass)passRefreshDelay=Math.min(120000,Math.max(0,data.expiresAtMs-Date.now()));
  tier.textContent=pass||data.reason==='verified_live_trial'?'PLUS TRIAL':'PLUS MEMBER';
  label.textContent=pass?'Complimentary access · no billing':data.reason==='verified_live_trial'?'Trial active':'Active membership';
  link.href=pass?'/complimentary-pass.html':'/member-welcome.html#membership-state';
  link.setAttribute('aria-label',pass?'Manage your complimentary PLUS trial':'View your KINDELORA PLUS membership');
  personalise(true);
  strip.dataset.verifiedReason=data.reason;
  strip.hidden=false;measure();
 }catch{if(seq===generation)clear();}
 finally{clearTimeout(timeout);if(seq===generation&&!document.hidden&&!stopped&&!strip.hidden)refreshTimer=setTimeout(refresh,passRefreshDelay);}
}
for(const id of ['signout','logout'])document.getElementById(id)?.addEventListener('click',()=>{stopped=true;invalidate();},{capture:true});
window.addEventListener('pagehide',invalidate);window.addEventListener('pageshow',event=>{if(event.persisted){stopped=false;refresh();}});
document.addEventListener('visibilitychange',()=>document.hidden?invalidate():refresh());
window.addEventListener('offline',invalidate);window.addEventListener('online',refresh);
refresh();
})();
