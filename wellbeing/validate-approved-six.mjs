import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {auditUploadPlan} from './audit-upload-plan.mjs';
import {validateCandidate,verifyAudio} from './prepare-release.mjs';
import {finalDrafts} from './final-draft-register.mjs';
const root=process.argv[2];
if(!root)throw Error('Private package directory required');
const result=await auditUploadPlan(root);
assert.equal(result.sessions,6);
assert.equal(result.objects,13);
const evidence=JSON.parse(await readFile(join(root,'evidence.json'),'utf8'));
assert.equal(evidence.length,6);
const catalogue=JSON.parse(await readFile(join(root,'catalogue.json'),'utf8'));
for(const pin of finalDrafts){
 const rows=evidence.filter(p=>p.id===pin.id);
 assert.equal(rows.length,1);
 const e=rows[0];
 for(const k of Object.keys(pin))if(!['approved','commercialRightsVerified'].includes(k))assert.deepEqual(e[k],pin[k]);
 const file=join(root,'audio',pin.id+'.mp3');
 const session=validateCandidate(e,await readFile(file));
 verifyAudio(file,pin.duration);
 assert.deepEqual(JSON.parse(await readFile(join(root,'sessions',pin.id+'.json'),'utf8')),session);
 assert.deepEqual(catalogue.sessions.find(s=>s.id===pin.id),{id:pin.id,title:pin.title,duration:pin.duration,approved:true});
}
console.log('PASS: exact six approved masters, rights/acceptance evidence and 13-object package revalidated.');
