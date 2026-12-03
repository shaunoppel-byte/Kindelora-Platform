import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {validateCandidate} from './prepare-release.mjs';
import {readiness} from './content-readiness.mjs';
const bytes=Buffer.from('synthetic test fixture only'),sha256=createHash('sha256').update(bytes).digest('hex');
const s={id:'soundscapes-01',title:'Fixture',duration:120,mode:'recorded',cues:[],creator:'Fixture creator',attribution:'Fixture attribution',source:'https://example.invalid/recording',rightsEvidence:'Synthetic rights fixture',reviewer:'Fixture reviewer',approved:true,commercialRightsVerified:true,sha256,acceptanceMethod:'established-source',sourceAcceptance:{directive:'FOUNDER-2026-12-03',publicationUrl:'https://example.invalid/published',publisher:'Fixture publisher',establishedUseEvidence:'Synthetic publication fixture',suitabilityEvidence:'Synthetic suitability fixture',reputableSourceVerified:true,exactRecordingVerified:true,technicalPlaybackVerified:true,noCreativeAudioChanges:true,verifiedSha256:sha256}};
test('source acceptance needs no invented listening score, but rights and exact evidence remain mandatory',()=>{
 assert.equal(validateCandidate(s,bytes).approved,true);
 assert.equal(readiness([s]).categories.soundscapes.evidenceComplete,1);
 for(const change of [{approved:false},{commercialRightsVerified:false},{rightsEvidence:''},{mode:undefined},{listeningScore:10},{reviewer:''},{source:'http://example.invalid'},{sha256:'bad'}]){
  assert.throws(()=>validateCandidate({...s,...change},bytes));
  assert.equal(readiness([{...s,...change}]).categories.soundscapes.evidenceComplete,0);
 }
 for(const change of [{directive:'wrong'},{publicationUrl:''},{publisher:''},{establishedUseEvidence:''},{suitabilityEvidence:''},{technicalPlaybackVerified:false},{reputableSourceVerified:false},{exactRecordingVerified:false},{noCreativeAudioChanges:false},{verifiedSha256:'bad'}]){
  const candidate={...s,sourceAcceptance:{...s.sourceAcceptance,...change}};
  assert.throws(()=>validateCandidate(candidate,bytes));
  assert.equal(readiness([candidate]).categories.soundscapes.evidenceComplete,0);
 }
});
test('new narration cannot use the established-source shortcut',()=>{
 const candidate={...s,id:'meditate-01',mode:undefined,cues:[[0,'Fixture narration']]};
 assert.throws(()=>validateCandidate(candidate,bytes));
 assert.equal(validateCandidate({...candidate,acceptanceMethod:'listening',listeningScore:9.5},bytes).approved,true);
});
