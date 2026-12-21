// Offline operator tool. No network, credentials, live binding or execution path.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {plan} from './reflect-preview-plan.mjs';
import {sources} from './reflect-schema-reference.mjs';
import {inventorySQL} from '../functions/_lib/reflect-preview-schema.mjs';

const previewDigest='4307ad44e44f875703528b642f55d4e3bcee31b0b12a6fbee0d354bb5ddb57d5';
const guard='reflect_preview_schema_guard';
const core=['members','member_sessions','member_login_limits','reflect_vaults','reflect_entries',
 'plus_customers','plus_subscriptions','plus_orders'];

// Use only repository DDL, including SQLite's removal of IF NOT EXISTS.
// A concurrent creation must abort instead of silently skipping a definition.
function canonical(){
 const db=new DatabaseSync(':memory:');
 try{
  const objects=[];
  for(const file of sources){
   db.exec(readFileSync(new URL(file,import.meta.url),'utf8'));
   for(const row of db.prepare('SELECT name,type,tbl_name,sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY rowid').all()){
    if(!objects.some(o=>o.name===row.name))objects.push({...row,file:'ops/'+file});
   }
  }
  return objects;
 }finally{db.close()}
}

function check(objects){
 const tables=[...core,...objects.filter(o=>o.type==='table').map(o=>o.name)];
 const conditions=tables.map(name=>'NOT EXISTS (SELECT 1 FROM '+name+')');
 conditions.push('(SELECT count(*) FROM ('+inventorySQL+'))='+objects.length);
 const params=[];
 for(const {name,type,tbl_name,sql} of objects){
  conditions.push('EXISTS (SELECT 1 FROM sqlite_schema WHERE name=? AND type=? AND tbl_name=? AND sql=?)');
  params.push(name,type,tbl_name,sql);
 }
 return {sql:'INSERT INTO '+guard+' SELECT CASE WHEN '+conditions.join(' AND ')+' THEN 1 ELSE 0 END',params};
}

export async function buildBatch(rows){
 const review=await plan(rows);
 if(review.status==='stop')throw Error('Review schema drift');
 if(review.status==='exact')return [];
 const all=canonical(),missing=o=>review.files.includes(o.file);
 return [
  {sql:'CREATE TABLE '+guard+' (ok INTEGER NOT NULL CHECK(ok=1))',params:[]},
  check(all.filter(o=>!missing(o))),
  ...all.filter(missing).map(({sql})=>({sql,params:[]})),
  check(all),
  {sql:'DROP TABLE '+guard,params:[]}
 ];
}

export async function bundle({environment,database,uuid,productionIds,rows}){
 const valid=id=>typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
 if(environment!=='preview'||database!=='kindelora-wellbeing-preview'||!valid(uuid)||
  createHash('sha256').update(uuid).digest('hex')!==previewDigest||
  !Array.isArray(productionIds)||!productionIds.length||!productionIds.every(valid)||productionIds.includes(uuid)){
  throw Error('Check binding isolation');
 }
 return {database,expectedDatabaseDigest:previewDigest,statements:await buildBatch(rows)};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const input=readFileSync(0,'utf8');
  if(input.length>131072)throw Error();
  console.log(JSON.stringify(await bundle(JSON.parse(input))));
 }catch{
  console.error('Stop. Verify preview identity, production separation and schema evidence.');
  process.exitCode=1;
 }
}
