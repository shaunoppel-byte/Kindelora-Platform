import {reply,originOK} from '../member/_auth.js';
import {journalPrincipal} from '../../_lib/reflect-access.mjs';

const headers={'cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'};
const fail=(status,reason)=>reply({error:reason},status,headers);
const hex=v=>typeof v==='string'&&/^[a-f0-9]{1,65536}$/.test(v);
const id=v=>typeof v==='string'&&/^reflect-[a-f0-9]{32}$/.test(v);
export async function onRequestGet({request,env}){
 if(!originOK(request)||new URL(request.url).origin!=='https://kindelora.pages.dev')return fail(403,'invalid_origin');
 let user;try{user=await journalPrincipal(request,env,{existingOwner:true})}catch{return fail(503,'access_unavailable')}
 if(!user)return fail(401,'sign_in');
 try{
  const r=await env.DB.prepare('SELECT entry_id,revision,iv,ciphertext,created_at,updated_at FROM reflect_entries WHERE member_id=? AND revision>0 ORDER BY updated_at DESC,entry_id DESC').bind(user.id).all();
  if(r?.success!==true)return fail(503,'journal_unavailable');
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
  // A create must never replace a row. An update must never insert one.
  const statement=b.revision===1
   ?env.DB.prepare(`INSERT INTO reflect_entries(member_id,entry_id,revision,iv,ciphertext,updated_at)
      SELECT ?,?,1,?,?,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM reflect_vaults WHERE member_id=?)
      ON CONFLICT(member_id,entry_id) DO NOTHING`)
     .bind(user.id,b.entryId,b.iv,b.ciphertext,user.id)
   :env.DB.prepare(`UPDATE reflect_entries SET revision=?,iv=?,ciphertext=?,updated_at=CURRENT_TIMESTAMP
      WHERE member_id=? AND entry_id=? AND revision=?
      AND EXISTS (SELECT 1 FROM reflect_vaults WHERE member_id=?)`)
     .bind(b.revision,b.iv,b.ciphertext,user.id,b.entryId,b.revision-1,user.id);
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
   const r=await env.DB.prepare('DELETE FROM reflect_entries WHERE member_id=? AND entry_id=? AND revision=?').bind(user.id,b.entryId,b.revision).run();
   if(r?.success!==true||![0,1].includes(r.meta?.changes))return fail(503,'journal_unavailable');
   if(!r.meta.changes)return fail(409,'revision_conflict');
   return reply({deleted:true,entryId:b.entryId,revision:b.revision},200,headers);
  }catch{return fail(503,'journal_unavailable')}
 }
