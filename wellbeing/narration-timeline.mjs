// Shared pure cue scheduler. Audio playback remains a separate, user-controlled adapter.
export function createNarrationTimeline(script) {
 if (!script || !Number.isFinite(script.duration) || script.duration <= 0 || !Array.isArray(script.cues) || !script.cues.length) throw new TypeError('Invalid script');
 let previous=-1;
 const cues=script.cues.map((cue,index)=>{
  if(!Array.isArray(cue)||cue.length!==2)throw new TypeError('Invalid cue shape');
  const [at,text]=cue;
  if(index===0&&at!==0)throw new RangeError('Missing opening cue');
  if(!Number.isFinite(at)||at<0||at>=script.duration||at<=previous||typeof text!=='string'||!text.trim()) throw new RangeError('Invalid cue');
  previous=at;return Object.freeze({at,text});
 });
 let cursor=0,last=0,paused=false;
 function seek(seconds){if(!Number.isFinite(seconds)||seconds<0)throw new RangeError('Invalid time');last=seconds;cursor=cues.findIndex(c=>c.at>=seconds);if(cursor<0)cursor=cues.length;}
 return Object.freeze({
  pause(){paused=true;},
  resume(){paused=false;},
  seek,
  advance(seconds){
   if(!Number.isFinite(seconds)||seconds<0)throw new RangeError('Invalid time');
   if(paused)return [];
   if(seconds<last)seek(seconds);
   last=seconds;
   if(seconds>=script.duration){cursor=cues.length;return [];}
   let latest=null;
   while(cursor<cues.length&&cues[cursor].at<=seconds){latest=cues[cursor++];}
   // Never queue a burst of missed narration after a stalled tab.
   return latest&&seconds-latest.at<=2?[latest]:[];
  }
 });
}
