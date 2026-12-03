import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {validSessionId} from './catalogue-policy.mjs';
export async function auditUploadPlan(root){
 const plan=JSON.parse(await readFile(join(root,'upload-plan.json'),'utf8'));
 const catalogue=JSON.parse(await readFile(join(root,'catalogue.json'),'utf8'));
 if(!Array.isArray(plan)||!Array.isArray(catalogue.sessions)||catalogue.approved!==true||!catalogue.sessions.length||plan.length!==catalogue.sessions.length*2+1)throw Error('Invalid plan');
 const expected=new Map();
 for(const s of catalogue.sessions){
  if(!validSessionId(s.id)||s.approved!==true||expected.has('approved/audio/'+s.id+'.mp3'))throw Error('Invalid catalogue entry');
  expected.set('approved/audio/'+s.id+'.mp3','audio/'+s.id+'.mp3');
  expected.set('approved/sessions/'+s.id+'.json','sessions/'+s.id+'.json');
 }
 expected.set('approved/catalogue.json','catalogue.json');
 if(plan.at(-1)?.key!=='approved/catalogue.json')throw Error('Catalogue must be last');
 for(const item of plan){
  if(expected.get(item.key)!==item.file||!expected.has(item.key))throw Error('Unexpected or duplicate object');
  expected.delete(item.key);
  const bytes=await readFile(join(root,item.file));
  if(!bytes.length)throw Error('Empty object');
  if(item.file.endsWith('.mp3')){
   if(item.contentType!=='audio/mpeg'||item.customMetadata?.approved!=='true'||item.customMetadata?.commercialRightsVerified!=='true'||createHash('sha256').update(bytes).digest('hex')!==item.sha256)throw Error('Invalid audio evidence');
  }else{
   if(item.contentType!=='application/json')throw Error('Invalid JSON type');
   const data=JSON.parse(bytes);
   if(data.approved!==true)throw Error('Unapproved metadata');
   if(item.file.startsWith('sessions/')){
    const s=catalogue.sessions.find(s=>item.file==='sessions/'+s.id+'.json');
    if(!s||data.id!==s.id||data.title!==s.title||data.duration!==s.duration)throw Error('Session mismatch');
   }
  }
 }
 if(expected.size)throw Error('Missing objects');
 return {objects:plan.length,sessions:catalogue.sessions.length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(await auditUploadPlan(process.argv[2]));
