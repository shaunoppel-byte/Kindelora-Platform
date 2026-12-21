// Read only. Pipe a JSON array of schema metadata on stdin. This utility never
// connects to D1 or executes input SQL. Exit 0 exact, 2 missing, 1 stop/review.
import {pathToFileURL} from 'node:url';
import {definitions} from '../functions/_lib/reflect-schema-reference.mjs';
import {compareInventory,inventorySQL} from '../functions/_lib/reflect-preview-schema.mjs';
import {render} from './reflect-schema-reference.mjs';
import {readFileSync} from 'node:fs';

export async function plan(rows){
 const reviewed=readFileSync(new URL('../functions/_lib/reflect-schema-reference.mjs',import.meta.url),'utf8');
 if(reviewed!==render())throw Error('Review the source inventory before planning');
 const result=await compareInventory(rows);
 const groups=['founder-plus-schema.sql','plus-trial-schema.sql'];
 const missing=new Set(result.missing);
 const files=[];
 for(const file of groups){
  const names=Object.keys(definitions).filter(key=>definitions[key].file===file);
  if(names.length&&names.every(key=>missing.has(key))){
   files.push('ops/'+file);
   for(const name of names)missing.delete(name);
  }
 }
 // An absent permit or card-free baseline may mean the wrong environment.
 // Never plan a partial restore or trust a conflicting trigger.
 const blocked=missing.size>0||result.changed.length>0||result.unexpected!==0;
 return {status:blocked?'stop':result.exact?'exact':'missing',
  missing:result.missing,changed:result.changed,unexpected:result.unexpected,files:blocked?[]:files};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv[2]==='--query')console.log(inventorySQL);
 else try{
  const raw=readFileSync(0,'utf8');
  if(raw.length>131072)throw Error();
  const result=await plan(JSON.parse(raw));
  console.log(JSON.stringify(result));
  process.exitCode={exact:0,stop:1,missing:2}[result.status];
 }catch{
  console.error('Stop. Check the metadata array and reviewed definitions.');
  process.exitCode=1;
 }
}
