import {reply,ready,originOK,hash} from '../member/_auth.js';
import {journalPrincipal} from '../../_lib/reflect-access.mjs';

const headers={'cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'};
const fail=(status,reason)=>reply({error:reason},status,headers);
const hex=v=>typeof v==='string'&&/^[a-f0-9]{1,65536}$/.test(v);

// Scope a confirmation to this owner, vault and ordered entry versions.
// Keep the independent entry IV so delete/recreate at revision one is detected.
const inventory=`(SELECT json_group_array(json_array(entry_id,revision,iv)) FROM
 (SELECT entry_id,revision,iv FROM reflect_entries WHERE member_id=? ORDER BY entry_id))`;
const identity=(owner,row)=>hash(JSON.stringify([owner,row.wrapped_key,row.salt,row.iv]));
async function snapshot(db,owner){
 const row=await db.prepare(`SELECT wrapped_key,salt,iv,created_at,${inventory} AS versions
  FROM reflect_vaults WHERE member_id=?`).bind(owner,owner).first();
 if(!row)return null;
 const vaultId=await identity(owner,row);
 return {row,vaultId,count:JSON.parse(row.versions).length,confirmation:await hash(vaultId+':'+row.versions)};
}

export async function onRequestGet({request,env}){
 if(!originOK(request)||new URL(request.url).origin!=='https://kindelora.pages.dev')return fail(403,'invalid_origin');
 if(!ready(env)||typeof env.DB.prepare!=='function')return fail(503,'vault_unavailable');
 let user;try{user=await journalPrincipal(request,env,{existingOwner:true})}catch{return fail(503,'access_unavailable')}
 if(!user)return fail(401,'sign_in');
 try{
  if(request.headers.get('x-reflect-delete-preview')==='1'){
   const state=await snapshot(env.DB,user.id);
   if(!state)return fail(409,'vault_changed');
   const {count,confirmation,vaultId}=state;
   return reply({available:true,count,confirmation,vaultId},200,headers);
  }
  const row=await env.DB.prepare('SELECT wrapped_key,salt,iv,kdf_iterations,created_at,updated_at FROM reflect_vaults WHERE member_id=?').bind(user.id).first();
  return row?reply({available:true,vaultId:await identity(user.id,row),readOnly:user.readOnly,wrappedKey:row.wrapped_key,salt:row.salt,iv:row.iv,kdfIterations:row.kdf_iterations,createdAt:row.created_at,updatedAt:row.updated_at},200,headers):reply({available:false},200,headers);
 }catch{return fail(503,'vault_unavailable')}
}

export async function onRequestPut({request,env}){
 if(!originOK(request)||new URL(request.url).origin!=='https://kindelora.pages.dev')return fail(403,'invalid_origin');
 if(!ready(env)||typeof env.DB.prepare!=='function')return fail(503,'vault_unavailable');
 if((request.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()!=='application/json')return fail(415,'json_required');
 let user;try{user=await journalPrincipal(request,env)}catch{return fail(503,'access_unavailable')}
 if(!user)return fail(401,'sign_in');
 let raw;try{raw=await request.text()}catch{return fail(400,'invalid_request')}
 if(raw.length>65536)return fail(413,'body_too_large');
 let b;try{b=JSON.parse(raw)}catch{return fail(400,'invalid_json')}
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!== 'iv,kdfIterations,salt,wrappedKey'||b.kdfIterations!==250000||!hex(b.iv)||b.iv.length!==24||!hex(b.salt)||b.salt.length!==64||!hex(b.wrappedKey)||b.wrappedKey.length<32||b.wrappedKey.length>65536)return fail(400,'invalid_vault');
 try{
  const r=await env.DB.prepare(`INSERT INTO reflect_vaults(member_id,wrapped_key,salt,iv,kdf_iterations,updated_at)
   VALUES(?,?,?,?,?,CURRENT_TIMESTAMP)
   ON CONFLICT(member_id) DO NOTHING`).bind(user.id,b.wrappedKey,b.salt,b.iv,b.kdfIterations).run();
  if(!r?.success)return fail(503,'vault_unavailable');
  if(r.meta?.changes===0)return fail(409,'vault_exists');
  return r.meta?.changes===1?reply({available:true,vaultId:await identity(user.id,{wrapped_key:b.wrappedKey,salt:b.salt,iv:b.iv})},200,headers):fail(503,'vault_unavailable');
 }catch{return fail(503,'vault_unavailable')}
}

export async function onRequestDelete({request,env}){
 if(!originOK(request)||new URL(request.url).origin!=='https://kindelora.pages.dev')return fail(403,'invalid_origin');
 if(!ready(env)||typeof env.DB.prepare!=='function')return fail(503,'vault_unavailable');
 let user;try{user=await journalPrincipal(request,env,{existingOwner:true})}catch{return fail(503,'access_unavailable')}
 if(!user)return fail(401,'sign_in');
 const expected=request.headers.get('x-reflect-delete-confirmation');
 if(!expected||!/^[a-f0-9]{64}$/.test(expected))return fail(428,'confirmation_required');
 try{
  const state=await snapshot(env.DB,user.id);
  if(!state||state.confirmation!==expected)return fail(409,'vault_changed');
  const {row,count}=state;
  // D1 batches are transactional. Recheck inside the write statement so that
  // a concurrent edit between snapshot and batch leaves both tables intact.
  const results=await env.DB.batch([
   env.DB.prepare(`DELETE FROM reflect_vaults WHERE member_id=? AND wrapped_key=? AND salt=? AND iv=?
    AND created_at=? AND ${inventory}=?`).bind(user.id,row.wrapped_key,row.salt,row.iv,row.created_at,user.id,row.versions),
   env.DB.prepare(`DELETE FROM reflect_entries WHERE member_id=?
    AND NOT EXISTS (SELECT 1 FROM reflect_vaults WHERE member_id=?)`).bind(user.id,user.id)
  ]);
  if(results?.length!==2||!results.every(r=>r?.success===true))return fail(503,'vault_unavailable');
  if(results[0].meta?.changes===0)return fail(409,'vault_changed');
  return results[0].meta?.changes===1&&results[1].meta?.changes===count
   ?reply({deleted:true,count},200,headers):fail(503,'vault_unavailable');
 }catch{return fail(503,'vault_unavailable')}
}
