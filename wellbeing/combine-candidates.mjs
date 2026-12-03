import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {validSessionId,MAX_SESSIONS} from './catalogue-policy.mjs';
import {pathToFileURL} from 'node:url';
export async function combine(output,inputs){
 const seen=new Set(),hashes=new Set(),items=[];
 for(const input of inputs){
  const rows=JSON.parse(await readFile(join(input,'release.json'),'utf8'));
  if(!Array.isArray(rows))throw Error('Invalid batch');
  for(const s of rows){
   if(!validSessionId(s.id)||seen.has(s.id)||s.approved!==false||s.commercialRightsVerified!==false)throw Error('Invalid or duplicate draft');
   const bytes=await readFile(join(input,s.id+'.mp3'));
   const hash=createHash('sha256').update(bytes).digest('hex');
   if(!bytes.length||hash!==s.sha256||hashes.has(hash))throw Error('Invalid or duplicate audio');
   seen.add(s.id);hashes.add(hash);items.push({s,bytes});
  }
 }
 if(!items.length||items.length>MAX_SESSIONS)throw Error('Invalid batch size');
 await mkdir(output);
 for(const {s,bytes} of items)await writeFile(join(output,s.id+'.mp3'),bytes);
 await writeFile(join(output,'release.json'),JSON.stringify(items.map(x=>x.s),null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await combine(process.argv[2],process.argv.slice(3));
