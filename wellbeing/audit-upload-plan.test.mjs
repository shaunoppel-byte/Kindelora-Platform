import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {auditUploadPlan} from './audit-upload-plan.mjs';
test('private upload audit rejects tampering and catalogue-first order',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wellbeing-audit-'));
 try{
 const id='soundscapes-01',s={id,title:'Lake',duration:287,approved:true},audio=Buffer.from('fixture');
 await mkdir(join(root,'audio'));await mkdir(join(root,'sessions'));
 const put=(path,data)=>writeFile(join(root,path),JSON.stringify(data));
 await writeFile(join(root,'audio',id+'.mp3'),audio);
 await put('sessions/'+id+'.json',s);await put('catalogue.json',{approved:true,sessions:[s]});
 const plan=[{file:'audio/'+id+'.mp3',key:'approved/audio/'+id+'.mp3',contentType:'audio/mpeg',sha256:createHash('sha256').update(audio).digest('hex'),customMetadata:{approved:'true',commercialRightsVerified:'true'}},{file:'sessions/'+id+'.json',key:'approved/sessions/'+id+'.json',contentType:'application/json'},{file:'catalogue.json',key:'approved/catalogue.json',contentType:'application/json'}];
 await put('upload-plan.json',plan);assert.deepEqual(await auditUploadPlan(root),{objects:3,sessions:1});
 await put('upload-plan.json',[plan[2],plan[0],plan[1]]);await assert.rejects(auditUploadPlan(root),/Catalogue must be last/);
 await put('upload-plan.json',plan);await writeFile(join(root,'audio',id+'.mp3'),'tampered');await assert.rejects(auditUploadPlan(root),/Invalid audio evidence/);
 }finally{await rm(root,{recursive:true,force:true});}
});
