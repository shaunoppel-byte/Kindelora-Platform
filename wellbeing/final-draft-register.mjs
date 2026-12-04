// Exact six private masters transferred by run 47268194437. No approval inferred.
import {scripts} from './seren-scripts.mjs';
import {fallbackPlans} from './combined-fallback-plans.mjs';
const pins={
 'breathe-01':['A Moment of Calm','f6aa475ecf7dd18c996110a41bda965b52c8e93f3c2a7f2eae8f0e3dee30a9f6'],
 'reset-01':['Between Meetings','9778bb43503ebe0760bc195a017e340b41244753712ae61d521c7e99c6184620'],
 'sleep-01':['Let the Day Go','0967a5d161196332d422da7ade180204c7297e4aed59c7e0b204e781b620919e'],
 'meditate-01':['A Quiet Place Within','58ec4c4866ed0826fc9aa25f89c7c774adf62f967da1efb4fd216d4a84f0a729'],
 'daily-calm-01':['One Kind Moment','120c0a1940e91290a45518beeae0524f2a32a1b569de1579d541f097e792ea70'],
 'soundscapes-01':['Lake Ontario Waves','acb01230839cf3b452a13ac746fd684b2acb8b3ab05e753d300fdcf42f8f0525']
};
export const finalDrafts=Object.freeze(Object.entries(pins).map(([id,[title,sha256]])=>{
 const p=fallbackPlans.find(x=>x.id===id);
 const metadata=id==='soundscapes-01'?{duration:287,cues:[],mode:'recorded',creator:'Dsw4',source:'https://commons.wikimedia.org/wiki/File:Waves.ogg',attribution:'Dsw4, Lake Ontario water sounds, Wikimedia Commons, public domain; converted to MP3.'}:{
 duration:p?.duration??scripts[id].duration,cues:p?p.cues.map(({at,text})=>[at,text]):scripts[id].cues,creator:'KINDELORA / SEREN',source:'Original KINDELORA script; Kokoro af_heart narration and procedural ambience'
 };
 return Object.freeze({id,title,sha256,...metadata,approved:false,commercialRightsVerified:false});
}));
