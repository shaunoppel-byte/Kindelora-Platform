import {draftLibrary} from './session-library.mjs';
import {narrationManifest} from './narration-manifest.mjs';
const ids=['breathe-01','breathe-02','breathe-03','sleep-01','sleep-08','sleep-12','reset-01','reset-04','reset-06'];
export function launchBatch(){
 const manifest=narrationManifest();
 return ids.map(id=>{
 const session=draftLibrary.find(s=>s.id===id),recording=manifest.find(s=>s.id===id);
 if(!session||!recording)throw new Error('Missing launch session '+id);
 return {...recording,title:session.title,product:session.product,voice:'Seren',provider:'Kokoro',providerVoice:'Heart',voiceId:'af_heart',speed:0.75,approved:false,commercialRightsVerified:false};
 });
}

// First production wave only; this does not approve or publish content.
export function minimumLaunchBatch(){
 const ids=['breathe-01','sleep-01','reset-01'];
 const batch=launchBatch();
 return ids.map(id=>{const entry=batch.find(s=>s.id===id);if(!entry)throw new Error('Missing minimum launch session '+id);return entry;});
}
