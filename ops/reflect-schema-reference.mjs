// Build the reviewed preview definition inventory entirely in memory.
// No database binding, external input or remote execution.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
export const sources=['founder-plus-schema.sql','plus-trial-schema.sql',
 'complimentary-plus-trial-schema.sql','reflect-preview-permit.sql'];
export const fingerprint=sql=>createHash('sha256').update(sql.replaceAll('\r\n','\n').trim()).digest('hex');
export function reference(){
 const db=new DatabaseSync(':memory:');
 try{
  const inventory={};
  for(const file of sources){
   const source=readFileSync(new URL(file,import.meta.url),'utf8');
   db.exec(source);
   for(const row of db.prepare('SELECT name,type,tbl_name,sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY name').all()){
    if(Object.hasOwn(inventory,row.name))continue;
    inventory[row.name]={file,type:row.type,table:row.tbl_name,digest:fingerprint(row.sql)};
   }
  }
  return inventory;
 }finally{db.close()}
}
export function render(){
 return '// Generated from reviewed operator SQL by ops/reflect-schema-reference.mjs.\n'+
  'export const definitions='+JSON.stringify(reference(),null,1)+';\n';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.stdout.write(render());
