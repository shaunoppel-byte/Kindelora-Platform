import {definitions} from './reflect-schema-reference.mjs';
import {hash} from '../api/member/_auth.js';

// Only metadata from the four reviewed schema files. Do not read member rows.
// SQLite creates automatic indexes with null SQL. Explicit extras need review.
export const inventorySQL=`SELECT name,type,tbl_name,sql FROM sqlite_schema
 WHERE sql IS NOT NULL AND tbl_name IN ('plus_complimentary_grants',
 'plus_trial_reservations','plus_complimentary_trials','reflect_preview_permit',
 'reflect_preview_accounts') ORDER BY name`;

export async function compareInventory(rows){
 if(!Array.isArray(rows))throw Error('Missing preview metadata');
 const seen=new Set(),changed=[],missing=[];
 let unexpected=0;
 for(const row of rows){
  if(!row||typeof row.name!=='string'||typeof row.sql!=='string'||seen.has(row.name))throw Error('Ambiguous preview metadata');
  seen.add(row.name);
  if(!Object.hasOwn(definitions,row.name)){unexpected++;continue}
  const expected=definitions[row.name];
  if(row.type!==expected.type||row.tbl_name!==expected.table||
    await hash(row.sql.replaceAll('\r\n','\n').trim())!==expected.digest)changed.push(row.name);
 }
 for(const name of Object.keys(definitions))if(!seen.has(name))missing.push(name);
 return {exact:!unexpected&&!missing.length&&!changed.length,missing,changed,unexpected};
}

export async function previewSchemaReady(db){
 try{
  const result=await db.prepare(inventorySQL).all();
  return result?.success===true&&(await compareInventory(result.results)).exact;
 }catch{return false}
}
