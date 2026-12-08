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
// A journey entry is an explicitly saved listening moment, not a medical outcome.
export function validMoment(x){
 return validSessionId(x?.id)&&typeof x.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.day)&&Number.isFinite(Date.parse(x.day+'T00:00:00Z'))&&new Date(x.day+'T00:00:00Z').toISOString().slice(0,10)===x.day&&Number.isInteger(x.seconds)&&x.seconds>0&&x.seconds<=86400;
}
function cleanMoments(items){
 const entries=new Map();
 for(const x of (Array.isArray(items)?items.slice(0,180):[])){if(!validMoment(x))continue;const key=x.day+':'+x.id;const prior=entries.get(key);if(!prior||prior.seconds<x.seconds)entries.set(key,{id:x.id,day:x.day,seconds:x.seconds});}
 return [...entries.values()].sort((a,b)=>b.day.localeCompare(a.day)).slice(0,90);
}
export function journeySummary(items){
 const moments=cleanMoments(items);
 return {moments:moments.length,seconds:moments.reduce((n,x)=>n+x.seconds,0),days:new Set(moments.map(x=>x.day)).size};
}
export const collectionNames=Object.freeze({morning:'Morning moments',evening:'Evening wind-down',anytime:'Anytime favourites'});
function cleanCollections(value){const out={};for(const name of Object.keys(collectionNames)){if(Array.isArray(value?.[name]))out[name]=[...new Set(value[name].slice(0,70).filter(validSessionId))].slice(0,30);}return out;}
export function readLibrary(storage,key){
 if(!safeKey(key))throw Error('invalid_scope');
 const raw=storage.getItem(key);if(!raw)return {enabled:false,favourites:[],resume:null};
 try{
  const d=JSON.parse(raw);
  if(d?.enabled!==true)return {enabled:false,favourites:[],resume:null};
  const favourites=Array.isArray(d.favourites)?[...new Set(d.favourites.filter(validSessionId))].slice(0,70):[];
  const r=d.resume;
  const resume=validSessionId(r?.id)&&Number.isInteger(r.seconds)&&r.seconds>0&&r.seconds<=86400?{id:r.id,seconds:r.seconds}:null;
  return {enabled:true,favourites,resume,...(Array.isArray(d.journey)?{journey:cleanMoments(d.journey)}:{}),...(d.collections&&typeof d.collections==='object'?{collections:cleanCollections(d.collections)}:{})};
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
  else if(action.type==='recordMoment'&&validMoment(action)){d.journey=cleanMoments([action,...(d.journey||[])]);}
  else if(action.type==='clearJourney'){delete d.journey;}
  else if(['collectionAdd','collectionRemove','collectionMove','collectionClear'].includes(action.type)&&Object.hasOwn(collectionNames,action.name)){
   const collections=cleanCollections(d.collections),items=collections[action.name]||[];
   if(action.type==='collectionClear'){delete collections[action.name];}
   else{if(!validSessionId(action.id))throw Error('invalid_action');const at=items.indexOf(action.id);
    if(action.type==='collectionAdd'){if(at<0){if(items.length>=30)throw Error('collection_full');items.push(action.id);}}
    else if(action.type==='collectionRemove'){if(at>=0)items.splice(at,1);}
    else{if(![-1,1].includes(action.direction)||at<0)throw Error('invalid_action');const next=at+action.direction;if(next>=0&&next<items.length)[items[at],items[next]]=[items[next],items[at]];}
    collections[action.name]=items;
   }d.collections=collections;
  }
  else throw Error('invalid_action');
 }
 storage.setItem(key,JSON.stringify(d));return d;
}
