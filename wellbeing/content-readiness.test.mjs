import test from 'node:test';
import assert from 'node:assert/strict';
import {readiness} from './content-readiness.mjs';
test('drafts count only as registered',()=>{
 const r=readiness([{id:'soundscapes-01',approved:false}]);
 assert.equal(r.categories.soundscapes.registered,1);
 assert.equal(r.categories.soundscapes.evidenceComplete,0);
 assert.equal(r.fullCoverage,false);
 assert.equal(r.deploymentVerified,false);
 assert.throws(()=>readiness([{id:'soundscapes-01'},{id:'soundscapes-01'}]),/duplicate/);
});
