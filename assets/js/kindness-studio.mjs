import {themes,cardDraft,shareText,wrapLines} from './kindness-studio-model.mjs';
const $=id=>document.getElementById(id),theme=$('card-theme'),recipient=$('recipient'),message=$('card-message'),sender=$('sender'),canvas=$('card-canvas'),panel=$('studio-preview'),status=$('studio-status'),readable=$('card-readable'),buttons=['download','share','copy'].map($);
let draft=null,file=null,generation=0;
function resetPreview(){generation++;draft=null;file=null;panel.hidden=true;$('studio-empty').hidden=false;readable.textContent='';canvas.setAttribute('aria-label','Your kindness card');canvas.getContext('2d')?.clearRect(0,0,canvas.width,canvas.height);for(const b of buttons)b.disabled=true;status.textContent='';}
function clear(){resetPreview();recipient.value='';sender.value='';message.value='';theme.value='signature';}
function paint(d){
 const g=canvas.getContext('2d');if(!g)throw Error('canvas unavailable');const w=canvas.width,h=canvas.height,colors=themes[d.theme].colors;
 const bg=g.createLinearGradient(0,0,w,h);colors.forEach((c,i)=>bg.addColorStop(i/2,c));g.fillStyle=bg;g.fillRect(0,0,w,h);
 const glow=g.createRadialGradient(840,270,5,840,270,650);glow.addColorStop(0,'#e6be8066');glow.addColorStop(1,'#e6be8000');g.fillStyle=glow;g.fillRect(0,0,w,h);
 g.strokeStyle='#e6c58e';g.lineWidth=3;g.strokeRect(44,44,w-88,h-88);g.textAlign='center';g.fillStyle='#f6d69d';g.font='62px Georgia, serif';g.fillText('✦',540,160);g.font='bold 54px Georgia, serif';g.fillText('KINDELORA',540,248);g.font='32px Georgia, serif';g.fillText(themes[d.theme].label,540,326);
 g.strokeStyle='#e6c58e';g.beginPath();g.moveTo(160,370);g.lineTo(920,370);g.stroke();
 g.fillStyle='#fff5e7';g.font='38px Georgia, serif';if(d.recipient)g.fillText('Dear '+d.recipient,540,448,850);
 let lines=[],size=52;for(;size>=28;size-=2){g.font=size+'px Georgia, serif';lines=wrapLines(d.message,t=>g.measureText(t).width,820);if(lines.length*size*1.35<=550)break;}
 if(size<28)throw Error('message does not fit');const step=size*1.35,start=760-(lines.length-1)*step/2;lines.forEach((line,i)=>g.fillText(line,540,start+i*step,820));
 g.fillStyle='#f6d69d';g.font='40px Georgia, serif';g.fillText(d.sender?'With kindness, '+d.sender:'With kindness',540,1120,850);g.font='24px system-ui, sans-serif';g.fillText('kindelora.pages.dev',540,1244);
}
$('template').addEventListener('click',()=>{resetPreview();message.value=themes[theme.value]?.message||themes.signature.message;});
for(const el of [theme,recipient,message,sender])el.addEventListener('input',resetPreview);
$('clear').addEventListener('click',clear);
$('preview').addEventListener('click',()=>{
 resetPreview();const d=cardDraft({theme:theme.value,recipient:recipient.value,message:message.value,sender:sender.value});if(!d.message){status.textContent='Write a message first.';message.focus();return;}
 try{paint(d);draft=d;const current=generation;readable.textContent=shareText(d);canvas.setAttribute('aria-label',shareText(d));panel.hidden=false;$('studio-empty').hidden=true;$('copy').disabled=false;
 canvas.toBlob(blob=>{if(current!==generation)return;if(!blob){status.textContent='Image unavailable. You can still copy the message.';return;}try{file=new File([blob],'KINDELORA-kindness-card.png',{type:'image/png'});$('download').disabled=false;$('share').disabled=false;status.textContent='Your card is ready.';}catch{status.textContent='Image export unavailable. You can still copy the message.';}},'image/png');
 }catch{status.textContent='We could not create the card. Try a shorter message.';}
});
function download(){if(!file)return;const u=URL.createObjectURL(file),a=document.createElement('a');a.href=u;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2500);status.textContent='Download requested. Check your device.';}
$('download').addEventListener('click',download);
$('share').addEventListener('click',async()=>{if(!file||!draft)return;const current=generation;try{if(typeof navigator.share==='function'&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'A little kindness from KINDELORA',text:shareText(draft)});if(current===generation)status.textContent='Share options completed.';}else{status.textContent='Image sharing is not supported on this device. Download the card or copy the message.';}}catch(e){if(current===generation)status.textContent=e?.name==='AbortError'?'Sharing cancelled.':'Sharing unavailable. Download or copy instead.';}});
$('copy').addEventListener('click',async()=>{if(!draft)return;const current=generation;try{await navigator.clipboard.writeText(shareText(draft));if(current===generation)status.textContent='Message copied.';}catch{if(current===generation)status.textContent='Copy unavailable. Select the readable message below the card.';}});
window.addEventListener('pagehide',clear);window.addEventListener('pageshow',e=>{if(e.persisted)clear();});clear();
