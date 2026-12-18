// Compatibility for cached PLUS pages. New trials use complimentary-pass-discovery.js.
'use strict';
(()=>{const link=document.getElementById('cx-trial-available-link');if(link){link.hidden=true;link.removeAttribute('href');}const status=document.getElementById('cx-trial-availability');if(status)status.textContent='Your free trial requires no card or automatic payment.';})();
