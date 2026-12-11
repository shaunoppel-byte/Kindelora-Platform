// Isolated browser API adapter candidate. Not wired to any live page; synthetic tests only.
export function createLocalVoice({Recognition,SpeechUtterance,synthesis,setTimer,clearTimer}={}){
 const fail=()=>{throw Error("local voice unavailable")};
 const language=x=>typeof x==="string"&&/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/.test(x);
 const consent=o=>o?.consent===true&&o.stationary===true&&language(o.lang);
 let active=null,closed=false;
 const probes=new Set();
 const lock=()=>{closed=true;for(const cancel of [...probes])cancel();active?.cancel();active=null;};
 const requireIdle=o=>{if(closed||active||!consent(o)||typeof setTimer!=="function"||typeof clearTimer!=="function")fail()};
 async function available(lang){
  if(closed||!language(lang)||typeof Recognition?.available!=="function"||typeof setTimer!=="function"||typeof clearTimer!=="function")return false;
  return new Promise(resolve=>{
   let done=false,timer=null;
   const finish=value=>{if(done)return;done=true;probes.delete(cancel);if(timer!==null)try{clearTimer(timer)}catch{}resolve(value===true&&!closed)};
   const cancel=()=>finish(false);probes.add(cancel);
   try{timer=setTimer(cancel,15000);Promise.resolve(Recognition.available({langs:[lang],processLocally:true})).then(x=>finish(x==="available"),cancel)}catch{cancel()}
  })
 }
 async function start(o){
  requireIdle(o);o=Object.freeze({lang:o.lang,consent:true,stationary:true});
  if(typeof Recognition!=="function")fail();
  let resolve,reject,finished=false,rec=null,timer=null,stopRequested=false,text="";
  const result=new Promise((ok,no)=>{resolve=ok;reject=no});result.catch(()=>{});
  const cleanup=()=>{if(timer!==null)clearTimer(timer);if(rec){rec.onresult=rec.onerror=rec.onend=null}if(active===handle)active=null};
  const finish=(ok,value)=>{if(finished)return;finished=true;cleanup();text="";if(ok)resolve(value);else reject(Error("local voice unavailable"))};
  const cancel=()=>{if(finished)return;finish(false);try{rec?.abort()}catch{}};
  const stop=()=>{if(finished)return result;if(!rec||stopRequested)return result;stopRequested=true;clearTimer(timer);timer=setTimer(cancel,10000);try{rec.stop()}catch{cancel()}return result};
  const handle=Object.freeze({cancel,stop,result});active=handle;
  try{
   timer=setTimer(cancel,15000);
   const ready=await Promise.race([available(o.lang),result.then(()=>false,()=>false)]);
   if(!ready||closed||finished)fail();
   clearTimer(timer);timer=null;
   rec=new Recognition();
   if(!("processLocally" in rec))fail();
   rec.processLocally=true;
   if(rec.processLocally!==true)fail();
   rec.lang=o.lang;rec.continuous=true;rec.interimResults=false;
   rec.onresult=e=>{
    if(finished||closed)return;
    try{
     if(!e.results||!Number.isSafeInteger(e.results.length)||e.results.length>10000)fail();
     const parts=[];
     for(let i=0;i<e.results.length;i++){const r=e.results[i];if(r?.isFinal===true){if(typeof r[0]?.transcript!=="string")fail();parts.push(r[0].transcript)}}
     const next=parts.join(" ");if(next.length>20000)fail();text=next;
    }catch{cancel()}
   };
   rec.onerror=cancel;
   rec.onend=()=>{if(finished)return;if(!text.trim()){finish(false);return}finish(true,text)};
   timer=setTimer(cancel,600000);
   rec.start();
   if(finished)fail();
   return handle;
  }catch{cancel();fail()}
 }
 function playback(o){
  requireIdle(o);
  if(typeof o.text!=="string"||!o.text.trim()||o.text.length>20000||!Number.isSafeInteger(o.revision)||o.revision<1||typeof SpeechUtterance!=="function"||typeof synthesis?.getVoices!=="function")fail();
  let voice;try{voice=synthesis.getVoices().find(v=>v.localService===true&&v.lang.toLowerCase()===o.lang.toLowerCase())}catch{fail()}
  if(!voice||synthesis.speaking||synthesis.pending)fail();
  const u=new SpeechUtterance(o.text);u.voice=voice;u.lang=o.lang;
  if(u.voice!==voice||u.voice.localService!==true||u.text!==o.text)fail();
  let resolve,reject,done=false,timer=null;
  const result=new Promise((ok,no)=>{resolve=ok;reject=no});result.catch(()=>{});
  const finish=ok=>{if(done)return;done=true;if(timer!==null)clearTimer(timer);u.onend=u.onerror=null;if(active===handle)active=null;if(ok&&!closed)resolve(Object.freeze({revision:o.revision,completed:true,method:"listen"}));else reject(Error("local voice unavailable"))};
  const cancel=()=>{if(done)return;finish(false);try{synthesis.cancel()}catch{}};
  const handle=Object.freeze({cancel,result});active=handle;
  u.onend=()=>finish(true);u.onerror=cancel;
  timer=setTimer(cancel,900000);
  try{synthesis.speak(u)}catch{cancel();fail()}
  return handle;
 }
 return Object.freeze({available,start,playback,lock});
}
