// Public, device-local suggestions only. No storage, network calls or identity inference.
const moments=Object.freeze({
 morning:Object.freeze({greeting:'Good morning',label:'A gentle start',category:'breathe',copy:'Give yourself a little space before the day begins.'}),
 afternoon:Object.freeze({greeting:'Good afternoon',label:'A moment to reset',category:'reset',copy:'A small pause can be enough. Take this moment at your own pace.'}),
 evening:Object.freeze({greeting:'Good evening',label:'Let the day settle',category:'sleep',copy:'You have done enough for now. Make a little room for rest.'}),
 night:Object.freeze({greeting:'Welcome',label:'A quiet moment',category:'sleep',copy:'Whatever brings you here, there is no need to rush.'})
});
export function localMoment(hour){
 if(!Number.isInteger(hour)||hour<0||hour>23)return moments.night;
 return moments[hour>=5&&hour<12?'morning':hour>=12&&hour<17?'afternoon':hour>=17&&hour<22?'evening':'night'];
}
// Input must already be a server-verified released catalogue. Never invent sessions.
export function chooseMoment(sessions,hour,day,categoryOf){
 if(!Array.isArray(sessions)||!sessions.length)return null;
 const ordered=[...sessions].sort((a,b)=>a.id.localeCompare(b.id));
 const preferred=ordered.filter(s=>categoryOf(s.id)===localMoment(hour).category);
 const daily=ordered.filter(s=>categoryOf(s.id)==='daily-calm');
 const choices=preferred.length?preferred:daily.length?daily:ordered;
 const index=Number.isSafeInteger(day)?((day%choices.length)+choices.length)%choices.length:0;
 return choices[index];
}
