import {validSessionId,MAX_SESSIONS,categories,categoryOf} from './catalogue-policy.mjs';
const $=id=>document.getElementById(id);
const status=$('availability'),sessions=$('sessions'),tools=$('library-tools'),feature=$('daily-feature'),search=$('wb-search'),filter=$('wb-filter'),count=$('session-count');
const jumps=[...document.querySelectorAll('[data-wb-jump]')];
let generation=0,controller,initialCategoryNavigation=true,catalogue=[];
const ownCategory=value=>Object.hasOwn(categories,value);
const playerHref=id=>'./private-player.html?session='+encodeURIComponent(id);
function clear(){controller?.abort();generation++;catalogue=[];sessions.hidden=true;sessions.replaceChildren();feature.hidden=true;feature.replaceChildren();tools.hidden=true;search.value='';filter.value='';count.textContent='';for(const jump of jumps)jump.hidden=true;status.textContent='Checking availability…';}
function draw(){
 if(tools.hidden||document.hidden)return;
 const q=search.value.trim().toLocaleLowerCase().slice(0,100);
 const selected=ownCategory(filter.value)?filter.value:'';
 const matches=catalogue.filter(s=>(!selected||categoryOf(s.id)===selected)&&(!q||s.title.toLocaleLowerCase().includes(q)));
 sessions.replaceChildren();
 count.textContent=matches.length+' of '+catalogue.length+' released sessions';
 if(!matches.length){const p=document.createElement('p');p.textContent='No sessions match these filters. Try a different search or clear the filters.';sessions.append(p);return;}
 for(const [category,label] of Object.entries(categories)){
  if(selected&&category!==selected)continue;
  const items=matches.filter(s=>categoryOf(s.id)===category);
  if(!items.length&&q)continue;
  const heading=document.createElement('h2');heading.textContent=label;heading.id='wb-category-'+category;sessions.append(heading);
  if(!items.length){const p=document.createElement('p');p.textContent='No released sessions in this experience yet.';sessions.append(p);continue;}
  const list=document.createElement('ul');
  for(const s of items){const li=document.createElement('li'),a=document.createElement('a');a.href=playerHref(s.id);a.textContent=s.title+' · '+Math.ceil(s.duration/60)+' min';li.append(a);list.append(li);}
  sessions.append(list);
 }
}
function showFeature(){
 const ordered=[...catalogue].sort((a,b)=>a.id.localeCompare(b.id));
 const day=Math.floor(Date.now()/86400000);
 const daily=ordered.filter(s=>categoryOf(s.id)==='daily-calm');
 const choices=daily.length?daily:ordered;
 const s=choices[day%choices.length];if(!s)return;
 const label=document.createElement('p');label.className='eyebrow';label.textContent='YOUR MOMENT FOR TODAY';
 const heading=document.createElement('h2');heading.textContent=s.title;
 const desc=document.createElement('p');desc.textContent=categories[categoryOf(s.id)]+' · '+Math.ceil(s.duration/60)+' min · Featured from the released library';
 const link=document.createElement('a');link.href=playerHref(s.id);link.textContent='Begin your moment →';
 feature.replaceChildren(label,heading,desc,link);feature.hidden=false;
}
search.addEventListener('input',draw);filter.addEventListener('change',draw);
$('wb-clear').addEventListener('click',()=>{search.value='';filter.value='';draw();search.focus();});
for(const jump of jumps){jump.addEventListener('click',()=>{if(tools.hidden)return;const category=jump.dataset.wbJump;if(!ownCategory(category))return;search.value='';filter.value=category;draw();});}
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
   if(data.ok!==true||!Array.isArray(data.sessions)||data.sessions.some(s=>categoryOf(s?.id)!==category))throw new Error('unavailable');return data.sessions;
  }));
  const data={ok:true,sessions:batches.flat()};
  if(stale())return;
  if(data.ok!==true||!Array.isArray(data.sessions)||data.sessions.length>MAX_SESSIONS)throw new Error('unavailable');
  const seen=new Set(),validated=[];
  for(const s of data.sessions){
   if(seen.has(s.id)||typeof s.id!=='string'||!validSessionId(s.id)||typeof s.title!=='string'||!s.title.trim()||s.title.length>500||!Number.isInteger(s.duration)||s.duration<=0)throw new Error('unavailable');
   seen.add(s.id);validated.push({id:s.id,title:s.title,duration:s.duration});
  }
  if(!validated.length){status.textContent='No wellbeing sessions are currently available.';return;}
  catalogue=validated;
  tools.hidden=false;sessions.hidden=false;for(const jump of jumps)jump.hidden=false;
  const target=initialCategoryNavigation?Object.keys(categories).find(category=>location.hash==='#wb-category-'+category):null;
  if(target)filter.value=target;
  draw();showFeature();status.textContent='Choose a moment for yourself.';
  if(initialCategoryNavigation){initialCategoryNavigation=false;if(target)document.getElementById('wb-category-'+target)?.scrollIntoView({block:'start'});}
 }catch{if(!stale()){clear();status.textContent='Wellbeing sessions are not currently available. Please check again later.';}}
}
check();
window.addEventListener('pagehide',clear);
window.addEventListener('pageshow',e=>{if(e.persisted)check();});
document.addEventListener('visibilitychange',()=>document.hidden?clear():check());
