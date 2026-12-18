// Compatibility for cached checkout pages: no provider-authorised trial offer.
'use strict';
(()=>{const link=document.getElementById('trial-entry');if(link){link.hidden=true;link.style.display='none';link.removeAttribute('href');}})();
