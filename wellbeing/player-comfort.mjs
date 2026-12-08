// Pure foreground timer and already-authorized guidance display helpers.
export function timerDeadline(minutes,now){
 return [5,10,15,30].includes(minutes)&&Number.isSafeInteger(now)&&now>=0&&Number.isSafeInteger(now+minutes*60000)?now+minutes*60000:null;
}
export function remainingSeconds(deadline,now){
 return Number.isSafeInteger(deadline)&&Number.isSafeInteger(now)?Math.max(0,Math.ceil((deadline-now)/1000)):0;
}
export function readableCues(cues,duration){
 if(!Array.isArray(cues)||!Number.isFinite(duration)||duration<=0)return [];
 return cues.filter(c=>Array.isArray(c)&&c.length===2&&Number.isFinite(c[0])&&c[0]>=0&&c[0]<duration&&typeof c[1]==='string'&&c[1].trim()).map(([at,text])=>({at,text}));
}
