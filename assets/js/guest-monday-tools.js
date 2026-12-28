(()=>{'use strict';
const d=document,n=navigator,section=d.getElementById('new-year-reflection');
if(!section)return;
const get=id=>d.getElementById('guest-monday-'+id);
const url="https://kindelora.pages.dev/motivational-monday.html#new-year-reflection",title=(section.querySelector?.('h2')?.textContent?.trim()||'KINDELORA')+" | Motivational Monday";
const share=get('share'),copy=get('copy'),ss=get('share-status');
if(typeof n.share==='function'){share.hidden=false;share.addEventListener('click',async()=>{try{await n.share({title,url});ss.textContent='Reflection shared.';}catch(e){if(e.name!=='AbortError')ss.textContent='Sharing unavailable. Use WhatsApp or copy the direct link.';}});}
if(n.clipboard&&typeof n.clipboard.writeText==='function'){copy.hidden=false;copy.addEventListener('click',async()=>{try{await n.clipboard.writeText(url);ss.textContent='Reflection link copied.';}catch{ss.textContent='Copy unavailable. Use the direct link below.';}});}
const synth=window.speechSynthesis,Utterance=window.SpeechSynthesisUtterance;
if(!synth||typeof Utterance!=='function')return;
const play=get('listen'),pause=get('pause'),stop=get('stop'),status=get('audio-status');
let active=null,paused=false;
function reset(message){active=null;paused=false;play.disabled=false;pause.hidden=true;stop.hidden=true;pause.textContent='Pause';status.textContent=message;}
function cancel(){const previous=active;reset('Playback stopped.');if(previous)synth.cancel();}
play.hidden=false;
play.addEventListener('click',()=>{if(active)return;const body=section.querySelector('.message-body');const text=Array.from(body.children).filter(el=>['H2','P','BLOCKQUOTE'].includes(el.tagName)||el.classList.contains('monday-signature')).map(el=>el.textContent.trim()).join('\n\n');const u=new Utterance(text);u.lang='en-ZA';u.rate=.9;active=u;play.disabled=true;pause.hidden=false;stop.hidden=false;status.textContent='Reading with your device voice.';u.onend=()=>{if(active===u)reset('Reflection complete.');};u.onerror=()=>{if(active===u)reset('Device narration unavailable. You can still read the reflection.');};try{synth.speak(u);}catch{reset('Device narration unavailable.');}});
pause.addEventListener('click',()=>{if(!active)return;try{if(paused){synth.resume();pause.textContent='Pause';status.textContent='Reading with your device voice.';}else{synth.pause();pause.textContent='Resume';status.textContent='Playback paused.';}paused=!paused;}catch{cancel();}});
stop.addEventListener('click',cancel);window.addEventListener('pagehide',()=>{if(active)cancel();});
})();