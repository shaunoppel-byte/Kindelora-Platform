import {validRecordedSession} from './recorded-session.mjs';
import {validSessionId,MAX_SESSIONS,categories,categoryOf} from './catalogue-policy.mjs';
import {createNarrationTimeline} from './narration-timeline.mjs';
// Shared browser/PWA client; never imports public draft content.
export async function loadPrivateSession(id,{fetcher=globalThis.fetch,signal}={}){
 if(!validSessionId(id))throw new Error('invalid_session');
 const options={credentials:'same-origin',cache:'no-store',redirect:'error',signal};
 const gate=await fetcher('/api/wellbeing/access',options);
 if(!gate.ok)throw new Error('access_unavailable');
 const decision=await gate.json();
 if(decision.entitled!==true||decision.available!==true)throw new Error('access_unavailable');
 const response=await fetcher('/api/wellbeing/session?id='+encodeURIComponent(id),options);
 if(!response.ok)throw new Error('session_unavailable');
 const payload=await response.json(),s=payload.session;
 if(payload.ok!==true||s?.id!==id||typeof s.title!=='string'||!Number.isInteger(s.duration)||s.duration<=0||!Array.isArray(s.cues))throw new Error('invalid_payload');
 if(s.mode==='recorded'){if(!validRecordedSession(s))throw new Error('invalid_recording');}else if(categoryOf(id)!=='soundscapes'||s.cues.length!==0)createNarrationTimeline(s);
 const pass=decision.reason==='complimentary_trial';
 if(pass&&(!Number.isSafeInteger(decision.expiresAtMs)||decision.expiresAtMs<=Date.now()))throw new Error('access_unavailable');
 return {session:s,audioUrl:'/api/wellbeing/audio?id='+encodeURIComponent(id),...(pass?{expiresAtMs:decision.expiresAtMs}:{})};
}
