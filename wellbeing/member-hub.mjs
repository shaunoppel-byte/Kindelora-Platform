import {validSessionId,MAX_SESSIONS,categories,categoryOf} from './catalogue-policy.mjs';
const status=document.getElementById('availability');
const sessions=document.getElementById('sessions');
let generation=0,controller,initialCategoryNavigation=true;
function clear(){controller?.abort();generation++;sessions.hidden=true;sessions.replaceChildren();status.textContent='Checking availability…';}
async function check(){
 clear();const current=generation;controller=new AbortController();
 const signal=controller.signal;
 if(document.hidden)return;
 const stale=()=>current!==generation||document.hidden;
 try{
  const response=await fetch('/api/wellbeing/access',{credentials:'same-origin',cache:'no-store',redirect:'error',signal});
  if(stale())return;
  if(response.status===401){status.textContent='Please sign in to check your membership access.';return;}
  if(response.status===403){status.textContent='Wellbeing sessions require an active PLUS membership.';return;}
  if(!response.ok)throw new Error('unavailable');
  const gate=await response.json();
  if(stale())return;
  if(gate.available!==true||gate.entitled!==true)throw new Error('unavailable');
  const batches=await Promise.all(Object.keys(categories).map(async category=>{
   const response=await fetch('/api/wellbeing/catalogue?category='+encodeURIComponent(category),{credentials:'same-origin',cache:'no-store',redirect:'error',signal});
   if(!response.ok)throw new Error('unavailable');const data=await response.json();
   if(data.ok!==true||!Array.isArray(data.sessions)||data.sessions.some(s=>categoryOf(s.id)!==category))throw new Error('unavailable');return data.sessions;
  }));
  const data={ok:true,sessions:batches.flat()};
  if(stale())return;
  if(data.ok!==true||!Array.isArray(data.sessions)||data.sessions.length>MAX_SESSIONS)throw new Error('unavailable');
  const groups=new Map(),seen=new Set();
  for(const s of data.sessions){
   if(seen.has(s.id)||typeof s.id!=='string'||!validSessionId(s.id)||typeof s.title!=='string'||!Number.isInteger(s.duration)||s.duration<=0)throw new Error('unavailable');
   seen.add(s.id);
   const li=document.createElement('li'),a=document.createElement('a');
   a.href='./private-player.html?session='+encodeURIComponent(s.id);
   a.textContent=s.title+' · '+Math.ceil(s.duration/60)+' min';
   li.append(a);const category=categoryOf(s.id);if(!groups.has(category))groups.set(category,document.createElement('ul'));groups.get(category).append(li);
  }
  if(!data.sessions.length){status.textContent='No wellbeing sessions are currently available.';return;}
  for(const [category,label] of Object.entries(categories)){const heading=document.createElement('h2');heading.textContent=label;heading.id='wb-category-'+category;if(groups.has(category)){sessions.append(heading,groups.get(category));}else{const note=document.createElement('p');note.textContent='Coming soon';sessions.append(heading,note);}}sessions.hidden=false;status.textContent='Choose a moment for yourself.';
  if(initialCategoryNavigation){initialCategoryNavigation=false;const target=Object.keys(categories).find(category=>location.hash==='#wb-category-'+category);if(target)document.getElementById('wb-category-'+target)?.scrollIntoView({block:'start'});}
 }catch{if(!stale())status.textContent='Wellbeing sessions are not currently available. Please check again later.';}
}
check();
window.addEventListener('pagehide',clear);
window.addEventListener('pageshow',e=>{if(e.persisted)check();});
document.addEventListener('visibilitychange',()=>document.hidden?clear():check());
