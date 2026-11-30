const status=document.getElementById('availability');
const sessions=document.getElementById('sessions');
async function check(){
 sessions.hidden=true;
 try{
  const response=await fetch('/api/wellbeing/access',{credentials:'same-origin',cache:'no-store',redirect:'error'});
  if(response.status===401){status.textContent='Please sign in to check your membership access.';return;}
  if(response.status===403){status.textContent='Wellbeing sessions require an active PLUS membership.';return;}
  if(!response.ok)throw new Error('unavailable');
  const gate=await response.json();
  if(gate.available!==true||gate.entitled!==true)throw new Error('unavailable');
  status.textContent='Your PLUS access is verified. Session availability is being prepared.';
 }catch{status.textContent='Guided sessions are not currently available. Please check again later.';}
}
check();
window.addEventListener('pageshow',e=>{if(e.persisted)check();});
