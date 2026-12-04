import test from 'node:test';
import assert from 'node:assert/strict';
import {launchEvidence} from './initial-launch-evidence.mjs';
import {applyEvidence} from './final-release-readiness.mjs';
import {acceptanceComplete} from './recording-acceptance.mjs';
import {readiness} from './content-readiness.mjs';
test('exact six initial launch acceptance records are complete without invented scores',()=>{
 const rows=applyEvidence(launchEvidence);
 assert.equal(rows.length,6);
 assert.equal(rows.filter(p=>p.acceptanceMethod==='founder-technical').length,5);
 assert.equal(rows.filter(p=>p.acceptanceMethod==='established-source').length,1);
 assert.ok(rows.every(p=>p.listeningScore==null&&acceptanceComplete(p)));
 assert.equal(readiness(rows).outstanding.length,0);
});
test('founder waiver is limited to five pinned original masters and real QA evidence',()=>{
 const p=applyEvidence(launchEvidence)[0];
 for(const changes of [{id:'breathe-02'},{sha256:'0'.repeat(64)},{creator:'Different'},{source:'Different'},{mode:'recorded'},{listeningScore:9.5}])assert.equal(acceptanceComplete({...p,...changes}),false);
 for(const changes of [{directive:'wrong'},{verifiedSha256:'wrong'},{qaRun:'wrong'},{fullDecodeVerified:false},{desktopPlaybackVerified:false},{mobilePlaybackVerified:false},{privateReadbackVerified:false},{transportSecurityVerified:false}])assert.equal(acceptanceComplete({...p,technicalAcceptance:{...p.technicalAcceptance,...changes}}),false);
 assert.equal(readiness([{...p,commercialRightsVerified:false}]).outstanding.length,1);
});
