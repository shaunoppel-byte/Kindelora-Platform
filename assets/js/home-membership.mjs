const cta=document.getElementById('wb-home-cta'),art=document.getElementById('wb-art-cta'),floating=document.getElementById('wb-floating-cta'),price=document.querySelector('.wb-price'),note=document.getElementById('wb-membership-note');
const cards=[...document.querySelectorAll('[data-wb-category]')];
const explore=document.getElementById('wb-hero-explore');
const free=document.getElementById('wb-free-first'),freeNote=document.getElementById('wb-free-note'),discovery=explore?.parentElement;
const checkout='/#plus-checkout-panel',hub='/wellbeing/member-hub.html';
const categories=new Set(['breathe','sleep','reset','meditate','daily-calm','soundscapes']);
let generation=0;
function render(member){
 const href=member?hub:checkout;
 const label=member?'Enter My Wellbeing Hub':'Unlock Your Wellbeing with PLUS';
 for(const link of [cta,art]){if(link){link.href=href;link.textContent=label+' →';link.setAttribute('aria-label',label);}}
 if(floating){floating.href=href;floating.setAttribute('aria-label',member?'My Wellbeing Hub':'Join KINDELORA Plus');if(floating.firstChild)floating.firstChild.textContent=member?'My Wellbeing Hub ':'Join KINDELORA Plus ';}
 for(const card of cards){const category=card.dataset.wbCategory;card.href=member&&categories.has(category)?hub+'#wb-category-'+category:checkout;}
 const dock=document.getElementById('dock-wellbeing');if(dock)dock.href=member?hub:'#wellbeing-showcase';
 if(price)price.hidden=member;if(note)note.hidden=member;
 // Only the existing independently verified Wellbeing access response can
 // simplify the hero; a PLUS badge alone is not a Wellbeing entitlement.
 if(explore)explore.hidden=member;
 // Keep the visual order identical to the keyboard order. Do not replace links or change their access gates.
 if(free&&art&&free.parentElement&&free.parentElement===art.parentElement){
  const actions=free.parentElement,first=member?art:free,second=member?free:art;
  if(actions.firstElementChild!==first)actions.insertBefore(first,second);
 }
 if(free){free.textContent=member?'Read a quiet reflection':'Find a free quiet moment';free.classList.toggle('secondary',member);if(member)free.removeAttribute('aria-describedby');else if(freeNote)free.setAttribute('aria-describedby','wb-free-note');}
 if(art)art.classList?.toggle('secondary',!member);
 if(freeNote)freeNote.hidden=member;
 if(discovery)discovery.hidden=member;
 if(showcase)showcase.dataset.verifiedWellbeing=String(member);
}
for(const link of document.querySelectorAll('[data-wb-plan]')){
 link.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const plan=link.dataset.wbPlan;
  if(plan!=='monthly'&&plan!=='annual')return;
  // Delegate selection to the existing checkout implementation. Never initiate payment here.
  const choice=document.getElementById('plus-'+plan+'-choice');
  if(choice&&!choice.disabled)choice.click();
 });
}
const showcase=document.getElementById('wellbeing-showcase');
if(showcase&&floating&&'IntersectionObserver' in window){
 const observer=new IntersectionObserver(([entry])=>{if(entry)floating.dataset.wbInview=String(entry.isIntersecting);});
 observer.observe(showcase);
}
async function refresh(){const current=++generation;try{const r=await fetch('/api/wellbeing/access',{credentials:'same-origin',cache:'no-store',redirect:'error'});const d=r.ok?await r.json():null;if(current===generation&&!document.hidden)render(d?.available===true&&d?.entitled===true);}catch{if(current===generation)render(false);}}
window.addEventListener('pagehide',()=>{generation++;render(false)});
window.addEventListener('pageshow',refresh);
window.addEventListener('offline',()=>{generation++;render(false)});
window.addEventListener('online',refresh);
document.addEventListener('visibilitychange',()=>{if(document.hidden){generation++;render(false)}else refresh()});
render(false);
refresh();
