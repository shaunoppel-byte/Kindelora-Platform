(()=>{'use strict';
const status=document.getElementById('podcast-release-status');
if(!status)return;
const controller=new AbortController();
const timer=setTimeout(()=>controller.abort(),8000);
(async()=>{try{
 const response=await fetch('/api/public/podcast-catalogue',{credentials:'omit',cache:'no-store',signal:controller.signal});
 if(!response.ok)throw Error('unavailable');
 const data=await response.json();
 if(!Array.isArray(data.episodes))throw Error('invalid');
 status.textContent=data.episodes.length?'Reviewed podcast metadata is available. Recording playback is not enabled on this page.':'No podcast recordings have been published yet. Enjoy the reading previews and separate guided reflection.';
}catch{status.textContent='Podcast publication status is temporarily unavailable. Reading previews remain available.';}finally{clearTimeout(timer);}})();
})();
