export const themes=Object.freeze({
 signature:Object.freeze({label:'Thinking of you',message:'Just a little reminder that you matter, you are appreciated, and someone is thinking of you today.',colors:['#21132e','#69465d','#38243c']}),
 strength:Object.freeze({label:'A little courage',message:'Take today one step at a time. Your effort matters, and you do not have to have everything figured out.',colors:['#142f2b','#42645a','#213a36']}),
 gratitude:Object.freeze({label:'A heartfelt thank you',message:'Your kindness makes a difference. Thank you for being you and for the light you bring into my life.',colors:['#432637','#8a5960','#432a40']})
});
const clean=(value,limit)=>Array.from(String(value??'').replace(/[\u0000-\u001f\u007f-\u009f]/g,' ').replace(/\s+/gu,' ').trim()).slice(0,limit).join('');
export function cardDraft({theme,recipient,message,sender}={}){
 const chosen=Object.hasOwn(themes,theme)?theme:'signature';
 return {theme:chosen,recipient:clean(recipient,40),message:clean(message,180),sender:clean(sender,40)};
}
export function shareText(draft){const d=cardDraft(draft);return [d.recipient?'Dear '+d.recipient:'',d.message,d.sender?'With kindness, '+d.sender:'','KINDELORA · https://kindelora.pages.dev/'].filter(Boolean).join('\n\n');}
export function wrapLines(value,measure,width){
 const lines=[];let line='';
 for(const word of String(value).split(' ')){
  if(!word)continue;
  const combined=line?line+' '+word:word;
  if(measure(combined)<=width){line=combined;continue;}
  if(line){lines.push(line);line='';}
  for(const char of Array.from(word)){if(line&&measure(line+char)>width){lines.push(line);line='';}line+=char;}
 }
 if(line)lines.push(line);
 return lines;
}
