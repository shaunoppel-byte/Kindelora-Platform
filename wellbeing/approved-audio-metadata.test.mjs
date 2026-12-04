import test from 'node:test';
import assert from 'node:assert/strict';
import {approvedAudioMetadata} from './approved-audio-metadata.mjs';
test('S3 lower-case and legacy R2 rights metadata require explicit matching true flags',()=>{
 const candidate=customMetadata=>({customMetadata,httpMetadata:{contentType:'audio/mpeg'}});
 for(const m of [{approved:'true',commercialRightsVerified:'true'},{approved:'true',commercialrightsverified:'true'}])assert.equal(approvedAudioMetadata(candidate(m)),true);
 for(const m of [{},{approved:'true'},{approved:'true',commercialrightsverified:'false'},{approved:'true',commercialRightsVerified:'true',commercialrightsverified:'false'},{approved:'false',Approved:'true',commercialrightsverified:'true'},{approved:true,commercialrightsverified:'true'}])assert.equal(approvedAudioMetadata(candidate(m)),false);
});
