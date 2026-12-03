export function validRecordedSession(s){
 return s?.mode==='recorded'&&Array.isArray(s.cues)&&s.cues.length===0&&['creator','attribution'].every(k=>typeof s[k]==='string'&&s[k].trim().length>0&&s[k].length<=500);
}
