import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {prepare} from './prepare-release.mjs';
test('private package emits catalogue last and rejects unapproved content',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wellbeing-'));
 try{
 const bytes=Buffer.from('test fixture only'),id='soundscapes-01',s={id,title:'Rain',duration:300,cues:[],sha256:createHash('sha256').update(bytes).digest('hex'),approved:true,commercialRightsVerified:true,listeningScore:9.5,reviewer:'fixture',rightsEvidence:'fixture',source:'fixture',creator:'fixture'};
 await writeFile(join(root,id+'.mp3'),bytes);
 await writeFile(join(root,'release.json'),JSON.stringify([{...s,approved:false}]));
 await assert.rejects(prepare(root,join(root,'rejected')));
 await assert.rejects(stat(join(root,'rejected')));
 await writeFile(join(root,'release.json'),JSON.stringify([s]));
 const out=join(root,'output');await assert.rejects(prepare(root,out));
 await assert.rejects(stat(out));
 await prepare(root,out,{probe:(path,duration)=>{assert.equal(path,join(root,id+'.mp3'));assert.equal(duration,300);}});
 const plan=JSON.parse(await readFile(join(out,'upload-plan.json'),'utf8'));
 assert.equal(plan.at(-1).key,'approved/catalogue.json');
 assert.equal(plan[0].sha256,s.sha256);
 assert.equal(plan[0].customMetadata.commercialRightsVerified,'true');
 assert.deepEqual(await readFile(join(out,plan[0].file)),bytes);
 }finally{await rm(root,{recursive:true,force:true});}
});
