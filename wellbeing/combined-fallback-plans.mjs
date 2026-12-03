// Original editorial alternatives; no third-party scripts or release approvals.
import {createNarrationTimeline} from './narration-timeline.mjs';
const drafts={
 'meditate-01':{title:'A Quiet Place Within',duration:120,cues:[
 [0,"Welcome. I'm Seren. For a little while, you can simply be here."],
 [15,"Choose a comfortable position. Keep your eyes open or soften your gaze."],
 [30,"Notice one sound nearby. You do not need to name it or change it."],
 [45,"Feel the support beneath you. Allow your hands to rest if that feels right."],
 [60,"When thoughts arrive, notice them kindly. There is no need to follow each one."],
 [75,"Return to a sound, a sensation, or your natural breath. Choose what feels comfortable."],
 [90,"Nothing needs to be perfect. You can stop at any point and return to your day."],
 [105,"Take a moment to notice the room around you. Thank you for being here."]]},
 'daily-calm-01':{title:'One Kind Moment',duration:120,cues:[
 [0,"Welcome. I'm Seren. This small moment is yours, whatever today has brought."],
 [15,"Find somewhere comfortable, if you can. Allow your breath to stay natural."],
 [30,"Notice something ordinary around you. Perhaps a colour, a sound, or a familiar object."],
 [45,"Think of one small kindness you could offer yourself today, without expecting anything in return."],
 [60,"It might be a drink of water, a quiet minute, or a little extra patience."],
 [75,"If nothing comes to mind, that is fine too. You do not have to solve anything now."],
 [90,"When you are ready, choose one gentle next step. There is no need to hurry."],
 [105,"Thank you for taking this moment. May you carry a little kindness into the rest of your day."]]}
};
export const fallbackPlans=Object.freeze(Object.entries(drafts).map(([id,s])=>{
 createNarrationTimeline(s);
 return {id,title:s.title,duration:s.duration,voice:'Seren',voiceId:'af_heart',speed:0.75,approved:false,commercialRightsVerified:false,cues:s.cues.map(([at,text],i)=>({at,text,index:i,windowSeconds:(s.cues[i+1]?.[0]??s.duration)-at}))};
}));
