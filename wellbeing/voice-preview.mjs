// Development-only browser voice preview; no external API or premium voice claim.
export function createVoicePreview(engine=globalThis.speechSynthesis, Utterance=globalThis.SpeechSynthesisUtterance){
 let enabled=false;
 const available=Boolean(engine&&Utterance);
 return Object.freeze({
 available,
 enable(){enabled=available;return enabled;},
 disable(){enabled=false;if(available)engine.cancel();},
 stop(){if(available)engine.cancel();},
 speak(text,voice=null){
  if(!enabled||!available||typeof text!=='string'||!text.trim())return false;
  engine.cancel();
  const u=new Utterance(text);u.rate=.82;u.pitch=.95;u.volume=.8;
  if(voice){if(!voice.localService)return false;u.voice=voice;}
  else {const local=engine.getVoices().find(v=>v.localService&&v.lang.startsWith('en'));if(!local)return false;u.voice=local;}
  engine.speak(u);return true;
 }
 });
}
