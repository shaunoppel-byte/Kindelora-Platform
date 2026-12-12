// Private library coordinator; host supplies authoritative account lifecycle and unlocked client.
// No storage of plaintext outside this in-memory view; no network or remote voice fallback here.
export function createReflectionLibrary({client,account,active,isUnlocked,player}){
 if(typeof account!=='string'||!account||typeof active!=='function'||typeof isUnlocked!=='function'||!client||!player)throw Error('Library unavailable');
 let epoch=0,closed=false,busy=false,ids=[],cursor=null,started=false,selected=null,text=null,handle=null,controller=null;
 const valid=()=>!closed&&active()===account&&isUnlocked()===true;
 function clearSelection(){const previous=handle;handle=null;selected=null;text=null;try{previous?.dispose();}catch{}}
 function lock(){epoch++;closed=true;controller?.abort();clearSelection();ids=[];cursor=null;started=false;}
 function check(g=epoch){if(g!==epoch||!valid()){lock();throw Error('Library locked');}}
 async function run(fn){check();if(busy)throw Error('Library busy');busy=true;const g=epoch,c=new AbortController();controller=c;try{await fn(g,c.signal);check(g);}finally{busy=false;if(controller===c)controller=null;}return state();}
 function state(){if(!valid())lock();return {locked:closed,busy:!closed&&busy,ids:[...ids],hasMore:!closed&&(!started||cursor!==null),selected,text,duration:handle?.duration??null};}
 return Object.freeze({state,lock,
  refresh(){return run(async g=>{clearSelection();ids=[];cursor=null;started=false;const page=await client.listRecordings('',10);check(g);ids=[...page.ids];cursor=page.nextCursor;started=true;});},
  next(){return run(async g=>{if(!started||cursor===null)throw Error('No more recordings');const page=await client.listRecordings(cursor,10);check(g);ids=[...ids,...page.ids];cursor=page.nextCursor;});},
  open(record){return run(async (g,signal)=>{if(!ids.includes(record))throw Error('Choose a listed recording');clearSelection();let result,loaded;try{result=await client.readRecording(record);check(g);if(!result||typeof result.text!=='string'||!result.text.trim()||!(result.audio instanceof Uint8Array))throw Error('Recording unavailable');loaded=await player.load(result.audio,{signal});check(g);if(!loaded||!Number.isFinite(loaded.duration)||loaded.duration<=0||loaded.duration>1800||!['play','pause','rate','dispose'].every(k=>typeof loaded[k]==='function'))throw Error('Invalid recording');handle=loaded;loaded=null;selected=record;text=result.text;}finally{if(result?.audio instanceof Uint8Array)result.audio.fill(0);try{loaded?.dispose();}catch{}}});},
  play(){return run(async g=>{if(!handle)throw Error('Choose a recording');try{await handle.play();check(g);}catch(e){clearSelection();throw e;}});},
  pause(){check();if(busy||!handle)throw Error('Recording unavailable');handle.pause();},
  rate(value){check();if(busy||!handle||![0.75,1,1.25,1.5,2].includes(value))throw Error('Recording unavailable');handle.rate(value);},
  remove(record,confirmed){return run(async g=>{if(confirmed!==true||!ids.includes(record))throw Error('Confirmation required');clearSelection();const result=await client.deleteRecording(record,true);check(g);if(result?.deleted!==true)throw Error('Deletion not confirmed');ids=ids.filter(id=>id!==record);});}
 });
}
