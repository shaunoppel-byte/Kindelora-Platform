import {createNarrationTimeline} from './narration-timeline.mjs';
import {createVoicePreview} from './voice-preview.mjs';
export function createSessionController(script,{voice=createVoicePreview(),onCue=()=>{}}={}){
 const timeline=createNarrationTimeline(script);
 let running=false;
 return Object.freeze({
  start({audio=false}={}){voice.disable();timeline.seek(0);timeline.resume();running=true;if(audio)voice.enable();},
  tick(seconds){if(!running)return;if(seconds>=script.duration){running=false;voice.disable();return;}for(const cue of timeline.advance(seconds)){onCue(cue.text);voice.speak(cue.text);}},
  pause(){running=false;timeline.pause();voice.stop();},
  resume(){timeline.resume();running=true;},
  seek(seconds){voice.stop();timeline.seek(seconds);},
  stop(){running=false;timeline.pause();voice.disable();},
  get audioAvailable(){return voice.available;}
 });
}
