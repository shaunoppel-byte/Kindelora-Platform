import {validSessionId} from './catalogue-policy.mjs';
const PREFIX='kin-wb-personal-v1:';
export async function verifiedLibraryKey({fetcher=globalThis.fetch,cryptoImpl=globalThis.crypto,signal}={}){
 const response=await fetcher('/api/member/entitlement',{credentials:'same-origin',cache:'no-store',redirect:'error',signal});
 if(!response.ok)throw Error('membership_unavailable');
 const data=await response.json();
 if(data.authenticated!==true||data.plus!==true||typeof data.memberId!=='string'||!data.memberId.trim()||data.memberId.length>200)throw Error('membership_unavailable');
 const bytes=await cryptoImpl.subtle.digest('SHA-256',new TextEncoder().encode(PREFIX+data.memberId));
 return PREFIX+Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
const safeKey=key=>typeof key==='string'&&/^kin-wb-personal-v1:[a-f0-9]{64}$/.test(key);
export function readLibrary(storage,key){
 if(!safeKey(key))throw Error('invalid_scope');
 const raw=storage.getItem(key);if(!raw)return {enabled:false,favourites:[],resume:null};
 try{
  const d=JSON.parse(raw);
  if(d?.enabled!==true)return {enabled:false,favourites:[],resume:null};
  const favourites=Array.isArray(d.favourites)?[...new Set(d.favourites.filter(validSessionId))].slice(0,70):[];
  const r=d.resume;
  const resume=validSessionId(r?.id)&&Number.isInteger(r.seconds)&&r.seconds>0&&r.seconds<=86400?{id:r.id,seconds:r.seconds}:null;
  return {enabled:true,favourites,resume};
 }catch{return {enabled:false,favourites:[],resume:null};}
}
export function changeLibrary(storage,key,action){
 const d=readLibrary(storage,key);
 if(action.type==='clear'){storage.removeItem(key);return {enabled:false,favourites:[],resume:null};}
 if(action.type==='enable'){d.enabled=true;}
 else{
  if(!d.enabled)throw Error('consent_required');
  if(action.type==='toggle'&&validSessionId(action.id)){
   d.favourites=d.favourites.includes(action.id)?d.favourites.filter(id=>id!==action.id):[...d.favourites,action.id].slice(0,70);
  }else if(action.type==='resume'&&validSessionId(action.id)&&Number.isInteger(action.seconds)&&action.seconds>0&&action.seconds<=86400){d.resume={id:action.id,seconds:action.seconds};}
  else if(action.type==='forgetResume'){d.resume=null;}
  else throw Error('invalid_action');
 }
 storage.setItem(key,JSON.stringify(d));return d;
}
