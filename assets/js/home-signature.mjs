import {localMoment} from './signature-moment.mjs';
const label=document.getElementById('wb-moment-label'),message=document.getElementById('wb-moment-copy'),panel=document.getElementById('wb-local-moment');
function refresh(){
 if(document.hidden||!label||!message||!panel)return;
 const moment=localMoment(new Date().getHours());
 label.textContent=moment.greeting+' · '+moment.label;
 message.textContent=moment.copy;
 panel.hidden=false;
}
window.addEventListener('pageshow',refresh);
document.addEventListener('visibilitychange',refresh);
refresh();
