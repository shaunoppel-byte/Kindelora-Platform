// Compare metadata only. Execute the repository migration in memory, never input SQL.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const query=`SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE (name IN ('reflect_entries','reflect_vaults','reflect_entries_updated') OR tbl_name IN ('reflect_entries','reflect_vaults')) AND sql IS NOT NULL ORDER BY name`;
export function checkVaultSchema(rows){
 if(!Array.isArray(rows))throw Error('Missing inventory');
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('CREATE TABLE members(id TEXT PRIMARY KEY)');
  db.exec(readFileSync(new URL('../migrations/20261219_reflect_phase2a.sql',import.meta.url),'utf8'));
  const expected=db.prepare(query).all();
  if(expected.length!==3)throw Error('Review the migration inventory');
  if(!rows.length)return 'absent';
  const normalize=value=>value.replaceAll('\r\n','\n').trim();
  if(rows.length!==expected.length)return 'stop';
  // The query orders by name. Duplicate, partial and unexpected definitions fail closed.
  return expected.every(({name,type,tbl_name,sql},i)=>{
   const row=rows[i];
   return row?.name===name&&row.type===type&&row.tbl_name===tbl_name&&
    typeof row.sql==='string'&&normalize(row.sql)===normalize(sql);
  })?'exact':'stop';
 }finally{db.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv[2]==='--query')console.log(query);
 else{
  let status='stop';
  try{
   const input=readFileSync(0,'utf8');
   if(input.length<=65536)status=checkVaultSchema(JSON.parse(input));
  }catch{}
  console.log(status);
  process.exitCode={exact:0,absent:2,stop:1}[status];
 }
}
