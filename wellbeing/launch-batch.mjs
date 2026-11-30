import {draftLibrary} from './session-library.mjs';
import {narrationManifest} from './narration-manifest.mjs';
const ids=['breathe-01','breathe-02','breathe-03','sleep-01','sleep-08','sleep-12','reset-01','reset-04','reset-06'];
export function launchBatch(){
 const manifest=narrationManifest();
 return ids.map(id=>{
 const session=draftLibrary.find(s=>s.id===id),recording=manifest.find(s=>s.id===id);
 if(!session||!recording)throw new Error('Missing launch session '+id);
 return {...recording,title:session.title,product:session.product,voice:'Hallie',voiceId:'8f71d16d1fa84544a4db41a18264d613',approved:false,commercialRightsVerified:false};
 });
}
