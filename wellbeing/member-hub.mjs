const status=document.getElementById('availability');
const sessions=document.getElementById('sessions');
let generation=0;
function clear(){generation++;sessions.hidden=true;sessions.replaceChildren();status.textContent='Checking availability…';}
async function check(){
 clear();const current=generation;
 if(document.hidden)return;
 const stale=()=>current!==generation||document.hidden;
 try{
  const response=await fetch('/api/wellbeing/access',{credentials:'same-origin',cache:'no-store',redirect:'error'});
  if(stale())return;
  if(response.status===401){status.textContent='Please sign in to check your membership access.';return;}
  if(response.status===403){status.textContent='Wellbeing sessions require an active PLUS membership.';return;}
  if(!response.ok)throw new Error('unavailable');
  const gate=await response.json();
  if(stale())return;
  if(gate.available!==true||gate.entitled!==true)throw new Error('unavailable');
  const catalogue=await fetch('/api/wellbeing/catalogue',{credentials:'same-origin',cache:'no-store',redirect:'error'});
  if(!catalogue.ok)throw new Error('unavailable');
  const data=await catalogue.json();
  if(stale())return;
  if(data.ok!==true||!Array.isArray(data.sessions)||data.sessions.length>40)throw new Error('unavailable');
  const list=document.createElement('ul');
  for(const s of data.sessions){
   if(typeof s.id!=='string'||!/^(?:breathe-(?:0[1-9]|10)|(?:sleep|reset)-(?:0[1-9]|1[0-5]))$/.test(s.id)||typeof s.title!=='string'||!Number.isInteger(s.duration)||s.duration<=0)throw new Error('unavailable');
   const li=document.createElement('li'),a=document.createElement('a');
   a.href='./private-player.html?session='+encodeURIComponent(s.id);
   a.textContent=s.title+' · '+Math.ceil(s.duration/60)+' min';
   li.append(a);list.append(li);
  }
  if(!data.sessions.length){status.textContent='No guided sessions are currently available.';return;}
  sessions.append(list);sessions.hidden=false;status.textContent='Choose a moment for yourself.';
 }catch{if(!stale())status.textContent='Guided sessions are not currently available. Please check again later.';}
}
check();
window.addEventListener('pagehide',clear);
window.addEventListener('pageshow',e=>{if(e.persisted)check();});
document.addEventListener('visibilitychange',()=>document.hidden?clear():check());
