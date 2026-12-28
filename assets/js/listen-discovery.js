(()=>{'use strict';
const root=document.getElementById('listen-discovery'),input=document.getElementById('listen-search'),clear=document.getElementById('listen-clear'),status=document.getElementById('listen-results');
if(!root||!input||!clear||!status)return;
const groups=Array.from(document.querySelectorAll('main .hero > div > details')).map(group=>({group,title:group.querySelector('summary').textContent,items:Array.from(group.querySelectorAll('ol > li'))}));
if(!groups.length)return;
function filter(){
 const terms=input.value.slice(0,120).trim().toLowerCase().split(/\s+/).filter(Boolean);
 let count=0;
 for(const {group,title,items} of groups){
 let visible=0;
 for(const item of items){const hay=(title+' '+item.textContent).toLowerCase();const match=terms.every(term=>hay.includes(term));item.hidden=!match;if(match){visible++;if(terms.length){const episode=item.querySelector('details');if(episode)episode.open=true;}}}
 group.hidden=visible===0;if(terms.length&&visible)group.open=true;count+=visible;
 }
 status.textContent=count+' reading preview'+(count===1?'':'s')+' found. No podcast recordings are included in these results.';
}
input.addEventListener('input',filter);clear.addEventListener('click',()=>{input.value='';filter();input.focus();});root.hidden=false;filter();
})();