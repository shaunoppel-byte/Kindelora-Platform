import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {combine} from './combine-candidates.mjs';
test('combines distinct draft batches and rejects collisions',async()=>{
 const root=await mkdtemp(join(tmpdir(),'wellbeing-'));
 try{
  for(const id of ['sleep-01','soundscapes-01']){
   const dir=join(root,id),bytes=Buffer.from(id);
   await mkdir(dir);await writeFile(join(dir,id+'.mp3'),bytes);
   await writeFile(join(dir,'release.json'),JSON.stringify([{id,sha256:createHash('sha256').update(bytes).digest('hex'),approved:false,commercialRightsVerified:false}]));
  }
  const a=join(root,'sleep-01'),b=join(root,'soundscapes-01');
  await combine(join(root,'out'),[a,b]);
  assert.equal(JSON.parse(await readFile(join(root,'out','release.json'))).length,2);
  await assert.rejects(combine(join(root,'bad'),[a,a]));
 }finally{await rm(root,{recursive:true,force:true});}
});
