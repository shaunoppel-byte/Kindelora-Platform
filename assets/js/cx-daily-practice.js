'use strict';
(()=>{
 const openMoment=hash=>{if(/^#moment-[1-7]$/.test(hash)){const moment=document.getElementById(hash.slice(1));if(moment instanceof HTMLDetailsElement)moment.open=true;}};
 document.addEventListener('click',event=>{const link=event.target.closest('a[href^="#moment-"]');if(link)openMoment(link.getAttribute('href'));});
 window.addEventListener('hashchange',()=>openMoment(location.hash));
 openMoment(location.hash);
})();
