// Founder-delegated acceptance for established recordings. Never infer a listening score.
import {validRecordedSession} from './recorded-session.mjs';
import {finalDrafts} from './final-draft-register.mjs';
const nonempty=v=>typeof v==='string'&&v.trim().length>0;
const https=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}};
export function acceptanceComplete(s){
 if(!s||!nonempty(s.reviewer))return false;
 // Listening remains the default; founder technical acceptance is exact-master scoped.
 if(s.acceptanceMethod===undefined||s.acceptanceMethod==='listening')
  return Number.isFinite(s.listeningScore)&&s.listeningScore>=9.5&&s.listeningScore<=10;
 if(s.acceptanceMethod==='founder-technical'){
  const pin=finalDrafts.find(p=>p.id===s.id&&p.mode!=='recorded');
  const e=s.technicalAcceptance;
  return !!pin&&s.mode!=='recorded'&&s.sha256===pin.sha256&&s.creator===pin.creator&&s.source===pin.source&&s.listeningScore==null&&
   e?.directive==='FOUNDER-2026-12-04-SEREN'&&e.verifiedSha256===pin.sha256&&e.qaRun==='47269239679'&&e.transferRun==='47268194437'&&
   e.fullDecodeVerified===true&&e.desktopPlaybackVerified===true&&e.mobilePlaybackVerified===true&&e.privateReadbackVerified===true&&e.transportSecurityVerified===true;
 }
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
