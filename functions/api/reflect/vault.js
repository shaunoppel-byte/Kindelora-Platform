import {reply,ready,member,originOK} from '../member/_auth.js';
import {verifyMemberPlusAccess} from '../../_lib/plus-trial-member-access.mjs';

const headers={'cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff'};
const fail=(status,reason)=>reply({error:reason},status,headers);
const hex=v=>typeof v==='string'&&/^[a-f0-9]{1,65536}$/.test(v);

async function entitled(request,env){
 if(!ready(env))return null;
 const user=await member(request,env);if(!user)return null;
 const access=await verifyMemberPlusAccess({env,verifiedIdentitySubject:user.id});
 return access.entitled?user:null;
}

export async function onRequestGet({request,env}){
 if(!originOK(request)||new URL(request.url).origin!=='https://kindelora.pages.dev')return fail(403,'invalid_origin');
 if(!ready(env)||typeof env.DB.prepare!=='function')return fail(503,'vault_unavailable');
 let user;try{user=await entitled(request,env)}catch{return fail(503,'access_unavailable')}
 if(!user)return fail(401,'sign_in');
 try{
  const row=await env.DB.prepare('SELECT wrapped_key,salt,iv,kdf_iterations,created_at,updated_at FROM reflect_vaults WHERE member_id=?').bind(user.id).first();
  return row?reply({available:true,wrappedKey:row.wrapped_key,salt:row.salt,iv:row.iv,kdfIterations:row.kdf_iterations,createdAt:row.created_at,updatedAt:row.updated_at},200,headers):reply({available:false},200,headers);
 }catch{return fail(503,'vault_unavailable')}
}

export async function onRequestPut({request,env}){
 if(!originOK(request)||new URL(request.url).origin!=='https://kindelora.pages.dev')return fail(403,'invalid_origin');
 if(!ready(env)||typeof env.DB.prepare!=='function')return fail(503,'vault_unavailable');
 if((request.headers.get('content-type')||'').split(';')[0].trim().toLowerCase()!=='application/json')return fail(415,'json_required');
 let user;try{user=await entitled(request,env)}catch{return fail(503,'access_unavailable')}
 if(!user)return fail(401,'sign_in');
 let raw;try{raw=await request.text()}catch{return fail(400,'invalid_request')}
 if(raw.length>65536)return fail(413,'body_too_large');
 let b;try{b=JSON.parse(raw)}catch{return fail(400,'invalid_json')}
 if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!== 'iv,kdfIterations,salt,wrappedKey'||b.kdfIterations!==250000||!hex(b.iv)||b.iv.length!==24||!hex(b.salt)||b.salt.length!==64||!hex(b.wrappedKey)||b.wrappedKey.length<32||b.wrappedKey.length>65536)return fail(400,'invalid_vault');
 try{
  const r=await env.DB.prepare(`INSERT INTO reflect_vaults(member_id,wrapped_key,salt,iv,kdf_iterations,updated_at)
   VALUES(?,?,?,?,?,CURRENT_TIMESTAMP)
   ON CONFLICT(member_id) DO UPDATE SET wrapped_key=excluded.wrapped_key,salt=excluded.salt,iv=excluded.iv,kdf_iterations=excluded.kdf_iterations,updated_at=CURRENT_TIMESTAMP`).bind(user.id,b.wrappedKey,b.salt,b.iv,b.kdfIterations).run();
  return r?.success?reply({available:true},200,headers):fail(503,'vault_unavailable');
 }catch{return fail(503,'vault_unavailable')}
}

export async function onRequestDelete({request,env}){
 if(!originOK(request)||new URL(request.url).origin!=='https://kindelora.pages.dev')return fail(403,'invalid_origin');
 if(!ready(env)||typeof env.DB.prepare!=='function')return fail(503,'vault_unavailable');
 let user;try{user=await entitled(request,env)}catch{return fail(503,'access_unavailable')}
 if(!user)return fail(401,'sign_in');
 try{
  const entries=await env.DB.prepare('DELETE FROM reflect_entries WHERE member_id=?').bind(user.id).run();
  const vault=await env.DB.prepare('DELETE FROM reflect_vaults WHERE member_id=?').bind(user.id).run();
  return entries?.success&&vault?.success?reply({deleted:true},200,headers):fail(503,'vault_unavailable');
 }catch{return fail(503,'vault_unavailable')}
}
