const entry=document.getElementById('wellbeing-member-entry');
let generation=0;
function hide(){generation++;entry.hidden=true;entry.style.setProperty('display','none','important');}
async function refresh(){
 hide();const current=generation;
 try{
 const response=await fetch('/api/wellbeing/access',{credentials:'same-origin',cache:'no-store',redirect:'error'});
 if(!response.ok)return;
 const data=await response.json();
 if(current!==generation||document.hidden||data.available!==true||data.entitled!==true)return;
 entry.hidden=false;entry.style.removeProperty('display');
 }catch{}
}
if(entry){
 for(const id of ['logout','signout'])document.getElementById(id)?.addEventListener('click',hide,{capture:true});
 window.addEventListener('pagehide',hide);
 window.addEventListener('pageshow',refresh);
 document.addEventListener('visibilitychange',()=>document.hidden?hide():refresh());
 refresh();
}
