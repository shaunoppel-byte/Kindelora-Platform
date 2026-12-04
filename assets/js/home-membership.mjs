const cta=document.getElementById('wb-home-cta'),art=document.getElementById('wb-art-cta'),floating=document.getElementById('wb-floating-cta'),price=document.querySelector('.wb-price'),note=document.getElementById('wb-membership-note');
let generation=0;
function render(member){
 const href=member?'/wellbeing/member-hub.html':'/checkout-preview.html';
 const label=member?'Enter Your Wellbeing Hub':'Unlock Your Wellbeing with PLUS';
 cta.href=href;cta.textContent=label+' →';
 art.href=href;art.setAttribute('aria-label',label);art.dataset.member=String(member);art.textContent=member?label+' →':'';
 floating.href=member?href:'#membership';floating.setAttribute('aria-label',member?'My Wellbeing Hub':'Join KINDELORA Plus');floating.firstChild.textContent=member?'My Wellbeing Hub ':'Join KINDELORA Plus ';
 price.hidden=member;note.hidden=member;
}
async function refresh(){const current=++generation;try{const r=await fetch('/api/wellbeing/access',{credentials:'same-origin',cache:'no-store',redirect:'error'});const d=r.ok?await r.json():null;if(current===generation&&!document.hidden)render(d?.available===true&&d?.entitled===true);}catch{if(current===generation)render(false);}}
window.addEventListener('pagehide',()=>{generation++;render(false)});
window.addEventListener('pageshow',refresh);
document.addEventListener('visibilitychange',()=>{if(document.hidden){generation++;render(false)}else refresh()});
refresh();
