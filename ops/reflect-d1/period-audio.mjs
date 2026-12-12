// Isolated audio coordinator. Adapter approval flags are release inputs, not evidence of locality or rights.
const maxBytes=8*1024*1024;
export function createPeriodAudio({session,isUnlocked,engine,player,archive}){
 if(typeof session?.onInvalidate!=='function')throw Error('Lifecycle unavailable');
 let bytes=null,transcript=null,handle=null,controller=null,busy=false,generation=0,revision=null,closed=false;
 function lock(){generation++;controller?.abort();controller=null;const old=handle;handle=null;bytes?.fill(0);bytes=null;transcript=null;revision=null;try{old?.dispose();}catch{}}
 const unsubscribe=session.onInvalidate(lock);
 function check(g=generation,r=revision){if(closed||g!==generation||isUnlocked()!==true||r!==session.revision()){lock();throw Error('Audio unavailable');}}
 function available(){if(!handle||busy)throw Error('Audio unavailable');check();return handle;}
 return Object.freeze({lock,close(){lock();closed=true;unsubscribe();},
  async generate(confirmed){
   if(closed||busy||confirmed!==true||isUnlocked()!==true||engine?.approvedLocal!==true||engine?.licensed!==true||typeof engine.render!=='function'||typeof player?.load!=='function')throw Error('Local narration unavailable');
   lock();const r=session.revision(),text=session.handoffNarration(true),g=generation,c=new AbortController();revision=r;controller=c;busy=true;let result,loaded;
   try{check(g,r);result=await engine.render(text,{signal:c.signal});check(g,r);
    if(result?.mime!=='audio/mpeg'||!(result.bytes instanceof Uint8Array)||result.bytes.length<4||result.bytes.length>maxBytes)throw Error('Invalid recording');
    bytes=result.bytes.slice();loaded=await player.load(bytes,{signal:c.signal});check(g,r);
    if(!loaded||!Number.isFinite(loaded.duration)||loaded.duration<=0||loaded.duration>1800||!['play','pause','seek','rate','dispose'].every(k=>typeof loaded[k]==='function'))throw Error('Invalid player');
    handle=loaded;transcript=text;loaded=null;return {duration:handle.duration,mime:'audio/mpeg'};
   }catch(e){try{loaded?.dispose?.();}catch{}lock();throw Error('Narration unavailable');}
   finally{if(result?.bytes instanceof Uint8Array)result.bytes.fill(0);busy=false;if(controller===c)controller=null;}
  },
  async play(){const h=available(),g=generation,r=revision;try{await h.play();check(g,r);}catch(e){if(g===generation)lock();throw Error('Playback unavailable');}},
  pause(){available().pause();},
  seek(seconds){const h=available();if(!Number.isFinite(seconds)||seconds<0||seconds>h.duration)throw Error('Invalid position');h.seek(seconds);},
  rate(value){const h=available();if(![0.75,1,1.25,1.5,2].includes(value))throw Error('Invalid speed');h.rate(value);},
  async saveToVault(record,confirmed){available();if(confirmed!==true||typeof archive?.saveRecording!=='function'||typeof transcript!=='string')throw Error('Archive unavailable');const g=generation,r=revision,c=new AbortController(),copy=bytes.slice(),text=transcript;controller=c;busy=true;try{check(g,r);const result=await archive.saveRecording(record,{text,audio:copy},true,c.signal);check(g,r);if(result?.created!==true||result.record!==record)throw Error('Archive not confirmed');return result;}finally{copy.fill(0);busy=false;if(controller===c)controller=null;}},
  download(confirmed){available();if(confirmed!==true)throw Error('Confirm copy outside private vault');return {filename:'reflect-personal-reflection.mp3',mime:'audio/mpeg',bytes:bytes.slice()};}
 });
}
