import {localMoment} from '../assets/js/signature-moment.mjs';
const heading=document.getElementById('sanctuary-greeting');
const generic='Welcome to your sanctuary.';
let generation=0,controller;
function clear(){generation++;controller?.abort();if(heading)heading.textContent=generic;}
async function refresh(){
 clear();if(!heading||document.hidden)return;
 const current=generation;controller=new AbortController();
 const options={credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal};
 const stale=()=>current!==generation||document.hidden;
 try{
  const gate=await fetch('/api/wellbeing/access',options);
  if(stale()||!gate.ok)return;
  const access=await gate.json();
  if(stale()||access.available!==true||access.entitled!==true)return;
  const response=await fetch('/api/member/preferences',options);
  if(stale()||!response.ok)return;
  const data=await response.json();
  const name=typeof data.preferred_name==='string'?data.preferred_name.trim():'';
  if(!stale()&&name.length>0&&name.length<=40&&!/[<>\x00-\x1f\x7f]/.test(name))heading.textContent=localMoment(new Date().getHours()).greeting+', '+name+'.';
 }catch{if(!stale())heading.textContent=generic;}
}
window.addEventListener('pagehide',clear);
window.addEventListener('pageshow',e=>{if(e.persisted)refresh();});
document.addEventListener('visibilitychange',()=>document.hidden?clear():refresh());
refresh();
