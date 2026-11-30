const status=document.getElementById('availability');
const sessions=document.getElementById('sessions');
async function check(){
 sessions.hidden=true;
 sessions.replaceChildren();
 try{
  const response=await fetch('/api/wellbeing/access',{credentials:'same-origin',cache:'no-store',redirect:'error'});
  if(response.status===401){status.textContent='Please sign in to check your membership access.';return;}
  if(response.status===403){status.textContent='Wellbeing sessions require an active PLUS membership.';return;}
  if(!response.ok)throw new Error('unavailable');
  const gate=await response.json();
  if(gate.available!==true||gate.entitled!==true)throw new Error('unavailable');
  const catalogue=await fetch('/api/wellbeing/catalogue',{credentials:'same-origin',cache:'no-store',redirect:'error'});
  if(!catalogue.ok)throw new Error('unavailable');
  const data=await catalogue.json();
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
 }catch{status.textContent='Guided sessions are not currently available. Please check again later.';}
}
check();
window.addEventListener('pageshow',e=>{if(e.persisted)check();});
