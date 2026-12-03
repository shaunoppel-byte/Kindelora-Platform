import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {validateCandidate} from './prepare-release.mjs';
const bytes=Buffer.from('test fixture'),s={id:'soundscapes-01',title:'Rain',duration:300,cues:[],sha256:createHash('sha256').update(bytes).digest('hex'),approved:true,commercialRightsVerified:true,listeningScore:9.5,reviewer:'fixture',rightsEvidence:'fixture',source:'fixture',creator:'fixture'};
test('release candidate requires explicit rights and listening evidence',()=>{assert.equal(validateCandidate(s,bytes).approved,true);for(const change of [{approved:false},{commercialRightsVerified:false},{listeningScore:9.4},{listeningScore:11},{reviewer:''},{sha256:'bad'},{id:'breathe-01'}])assert.throws(()=>validateCandidate({...s,...change},bytes));});
