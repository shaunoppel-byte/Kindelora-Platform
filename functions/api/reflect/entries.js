import {reply,originOK} from '../member/_auth.js';
import {journalPrincipal,vaultIdentity} from '../../_lib/reflect-access.mjs';

const headers={'cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'};
const fail=(status,reason)=>reply({error:reason},status,headers);
const hex=v=>typeof v==='string'&&/^[a-f0-9]{1,65536}$/.test(v);
const id=v=>typeof v==='string'&&/^reflect-[a-f0-9]{32}$/.test(v);
// Recheck the exact envelope in the mutation itself. A vault can be replaced
// between validating the request header and executing the write.
const matchingVault='EXISTS (SELECT 1 FROM reflect_vaults WHERE member_id=? AND wrapped_key=? AND salt=? AND iv=?)';
async function checkVault(request,db,owner){
 const expected=request.headers.get('x-reflect-vault');
 if(!expected||!/^[a-f0-9]{64}$/.test(expected))return {error:fail(428,'vault_required')};
 const row=await db.prepare('SELECT wrapped_key,salt,iv FROM reflect_vaults WHERE member_id=?').bind(owner).first();
 if(!row||await vaultIdentity(owner,row)!==expected)return {error:fail(409,'vault_changed')};
 return {args:[owner,row.wrapped_key,row.salt,row.iv]};
}
export async function onRequestGet({request,env}){
 if(!originOK(request)||new URL(request.url).origin!=='https://kindelora.pages.dev')return fail(403,'invalid_origin');
 let user;try{user=await journalPrincipal(request,env,{existingOwner:true})}catch{return fail(503,'access_unavailable')}
 if(!user)return fail(401,'sign_in');
 try{
  // Read the envelope and entries together so the identity and rows come
  // from one snapshot without repeating the envelope on every entry.
  const [vault,r]=await env.DB.batch([
   env.DB.prepare('SELECT wrapped_key,salt,iv FROM reflect_vaults WHERE member_id=?').bind(user.id),
   env.DB.prepare('SELECT entry_id,revision,iv,ciphertext,created_at,updated_at FROM reflect_entries WHERE member_id=? AND revision>0 ORDER BY updated_at DESC,entry_id DESC').bind(user.id)
  ]);
  if(vault?.success!==true||r?.success!==true||!Array.isArray(vault.results)||!Array.isArray(r.results))return fail(503,'journal_unavailable');
  const expected=request.headers.get('x-reflect-vault');
  if(!vault.results.length&&!expected&&!r.results.length)return reply({entries:[]},200,headers);
  if(!expected||!/^[a-f0-9]{64}$/.test(expected))return fail(428,'vault_required');
  if(!vault.results[0]||await vaultIdentity(user.id,vault.results[0])!==expected)return fail(409,'vault_changed');
  return reply({...(user.readOnly?{readOnly:true}:{}),entries:(r.results||[]).map(x=>({entryId:x.entry_id,revision:x.revision,iv:x.iv,ciphertext:x.ciphertext,createdAt:x.created_at,updatedAt:x.updated_at}))},200,headers);
 }catch{return fail(503,'journal_unavailable')}
}
export async function onRequestPost({request,env}){
 if(!originOK(request)||new URL(request.url).origin!=='https://kindelora.pages.dev')return fail(403,'invalid_origin');
 if((request.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()!=='application/json')return fail(415,'json_required');
 let user;try{user=await journalPrincipal(request,env)}catch{return fail(503,'access_unavailable')}
 if(!user)return fail(401,'sign_in');
 let raw;try{raw=await request.text()}catch{return fail(400,'invalid_request')}
 if(raw.length>70000)return fail(413,'body_too_large');
 let b;try{b=JSON.parse(raw)}catch{return fail(400,'invalid_json')}
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!=='ciphertext,entryId,iv,revision'||!id(b.entryId)||!Number.isSafeInteger(b.revision)||b.revision<1||b.revision>2147483647||!hex(b.iv)||b.iv.length!==24||!hex(b.ciphertext)||b.ciphertext.length<34||b.ciphertext.length>60034)return fail(400,'invalid_entry');
 try{
  const guard=await checkVault(request,env.DB,user.id);
  if(guard.error)return guard.error;
  // A create must never replace a row. An update must never insert one.
  const statement=b.revision===1
   ?env.DB.prepare(`INSERT INTO reflect_entries(member_id,entry_id,revision,iv,ciphertext,updated_at)
      SELECT ?,?,1,?,?,CURRENT_TIMESTAMP WHERE ${matchingVault}
      ON CONFLICT(member_id,entry_id) DO NOTHING`)
     .bind(user.id,b.entryId,b.iv,b.ciphertext,...guard.args)
   :env.DB.prepare(`UPDATE reflect_entries SET revision=?,iv=?,ciphertext=?,updated_at=CURRENT_TIMESTAMP
      WHERE member_id=? AND entry_id=? AND revision=?
      AND ${matchingVault}`)
     .bind(b.revision,b.iv,b.ciphertext,user.id,b.entryId,b.revision-1,...guard.args);
  const r=await statement.run();
  if(r?.success!==true||![0,1].includes(r.meta?.changes))return fail(503,'journal_unavailable');
  if(r.meta.changes===0)return fail(409,'revision_conflict');
  return reply({saved:true,entryId:b.entryId,revision:b.revision},200,headers);
 }catch{return fail(503,'journal_unavailable')}
}

 export async function onRequestDelete({request,env}){
  if(!originOK(request)||new URL(request.url).origin!=='https://kindelora.pages.dev')return fail(403,'invalid_origin');
  if((request.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()!=='application/json')return fail(415,'json_required');
  let user;try{user=await journalPrincipal(request,env,{existingOwner:true})}catch{return fail(503,'access_unavailable')}
  if(!user)return fail(401,'sign_in');
  let raw;try{raw=await request.text()}catch{return fail(400,'invalid_request')}
  if(raw.length>512)return fail(413,'body_too_large');
  let b;try{b=JSON.parse(raw)}catch{return fail(400,'invalid_json')}
  if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!=='entryId,revision'||!id(b.entryId)||!Number.isSafeInteger(b.revision)||b.revision<1||b.revision>2147483647)return fail(400,'invalid_entry');
  try{
   const guard=await checkVault(request,env.DB,user.id);
   if(guard.error)return guard.error;
   const r=await env.DB.prepare(`DELETE FROM reflect_entries WHERE member_id=? AND entry_id=? AND revision=? AND ${matchingVault}`).bind(user.id,b.entryId,b.revision,...guard.args).run();
   if(r?.success!==true||![0,1].includes(r.meta?.changes))return fail(503,'journal_unavailable');
   if(!r.meta.changes)return fail(409,'revision_conflict');
   return reply({deleted:true,entryId:b.entryId,revision:b.revision},200,headers);
  }catch{return fail(503,'journal_unavailable')}
 }
