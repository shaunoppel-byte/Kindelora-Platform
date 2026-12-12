// Isolated browser adapter. Only approved local audio bytes, no external URLs or persistence.
export function createBrowserAudioPlayer(audio){
 return Object.freeze({load(bytes,{signal}){
  if(signal.aborted)return Promise.reject(Error('Cancelled'));
  const url=URL.createObjectURL(new Blob([bytes],{type:'audio/mpeg'}));
  let disposed=false;
  const dispose=()=>{if(disposed)return;disposed=true;audio.pause();audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url);};
  return new Promise((resolve,reject)=>{
   let timer;
   const clean=()=>{clearTimeout(timer);audio.removeEventListener('loadedmetadata',ready);audio.removeEventListener('error',fail);signal.removeEventListener('abort',fail);};
   const fail=()=>{clean();dispose();reject(Error('Audio unavailable'));};
   const ready=()=>{clean();if(signal.aborted){dispose();reject(Error('Cancelled'));return;}resolve({duration:audio.duration,play:()=>audio.play(),pause:()=>audio.pause(),seek:x=>{audio.currentTime=x;},rate:x=>{audio.playbackRate=x;},dispose});};
   audio.addEventListener('loadedmetadata',ready);audio.addEventListener('error',fail);signal.addEventListener('abort',fail,{once:true});timer=setTimeout(fail,10000);audio.src=url;audio.load();
  });
 }});
}
// Must be invoked directly by an explicit user download gesture. Returned cleanup revokes only the temporary URL, not a saved copy.
export function handoffBrowserDownload(recording,doc=document){
 if(recording?.mime!=='audio/mpeg'||recording.filename!=='reflect-personal-reflection.mp3'||!(recording.bytes instanceof Uint8Array)||!recording.bytes.length)throw Error('Download unavailable');
 const url=URL.createObjectURL(new Blob([recording.bytes],{type:recording.mime}));recording.bytes.fill(0);
 const a=doc.createElement('a');a.href=url;a.download=recording.filename;a.hidden=true;doc.body.append(a);
 let timer;const cleanup=()=>{clearTimeout(timer);a.remove();URL.revokeObjectURL(url);};
 try{a.click();timer=setTimeout(cleanup,1000);return cleanup;}catch(e){cleanup();throw e;}
}
