import {draftLibrary} from './session-library.mjs';
export function narrationManifest(){
 return draftLibrary.map(({id,script})=>({id,duration:script.duration,reviewStatus:'draft',sessionKey:'approved/sessions/'+id+'.json',audioKey:'approved/audio/'+id+'.mp3',cues:script.cues.map(([at,text],i)=>({index:i,at,windowSeconds:(script.cues[i+1]?.[0]??script.duration)-at,text})),requiredEvidence:['editorial approval','commercial voice rights','audio timing and listening QA']}));
}
