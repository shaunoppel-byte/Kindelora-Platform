import test from 'node:test';
import assert from 'node:assert/strict';
import {applyEvidence} from './final-release-readiness.mjs';
import {finalDrafts} from './final-draft-register.mjs';
import {categoryOf} from './catalogue-policy.mjs';
test('exact six distinct categories, no default approvals or rights',()=>{
 assert.equal(finalDrafts.length,6);
 assert.equal(new Set(finalDrafts.map(p=>categoryOf(p.id))).size,6);
 assert.equal(new Set(finalDrafts.map(p=>p.sha256)).size,6);
 assert.ok(applyEvidence([]).every(p=>p.approved===false&&p.commercialRightsVerified===false));
 const {id,sha256}=finalDrafts[0];
 for(const evidence of [[{id,sha256:'bad'}],[{id,sha256},{id,sha256}],[{id,sha256,title:'replacement'}],[{id:'unknown',sha256}]])assert.throws(()=>applyEvidence(evidence));
 assert.equal(applyEvidence([{id,sha256,reviewer:'test fixture'}])[0].reviewer,'test fixture');
});
