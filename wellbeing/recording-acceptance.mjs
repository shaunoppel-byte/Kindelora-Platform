// Founder-delegated acceptance for established recordings. Never infer a listening score.
import {validRecordedSession} from './recorded-session.mjs';
const nonempty=v=>typeof v==='string'&&v.trim().length>0;
const https=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
export function acceptanceComplete(s){
 if(!s||!nonempty(s.reviewer))return false;
 // Existing listening-based acceptance remains unchanged for original or newly generated audio.
 if(s.acceptanceMethod===undefined||s.acceptanceMethod==='listening')
  return Number.isFinite(s.listeningScore)&&s.listeningScore>=9.5&&s.listeningScore<=10;
 if(s.acceptanceMethod!=='established-source'||!validRecordedSession(s))return false;
 // Source acceptance is an explicit alternate route, not a fictional listening score.
 const e=s.sourceAcceptance;
 return s.listeningScore==null&&e?.directive==='FOUNDER-2026-12-03'&&
  https(s.source)&&https(e.publicationUrl)&&nonempty(e.publisher)&&
  nonempty(e.establishedUseEvidence)&&nonempty(e.suitabilityEvidence)&&
  e.reputableSourceVerified===true&&e.exactRecordingVerified===true&&
  e.technicalPlaybackVerified===true&&e.noCreativeAudioChanges===true&&
  e.verifiedSha256===s.sha256&&/^[a-f0-9]{64}$/.test(s.sha256||'');
}
