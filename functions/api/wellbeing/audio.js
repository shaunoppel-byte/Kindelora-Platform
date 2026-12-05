import {approvedAudioMetadata} from '../../../wellbeing/approved-audio-metadata.mjs';
import {validSessionId,MAX_SESSIONS,categories,categoryOf} from '../../../wellbeing/catalogue-policy.mjs';
// Authenticated private SEREN audio. No public URL or fallback.
import {onRequestGet as access} from './access.js';
import {publishedSession} from './catalogue.js';
import {reply} from '../member/_auth.js';
export function parseAudioRange(value,size){
 if(!Number.isSafeInteger(size)||size<=0)return null;
 const m=/^bytes=(\d*)-(\d*)$/.exec(value);
 if(!m||(!m[1]&&!m[2]))return null;
 const a=m[1]?Number(m[1]):null,b=m[2]?Number(m[2]):null;
 if((a!==null&&!Number.isSafeInteger(a))||(b!==null&&!Number.isSafeInteger(b)))return null;
 const start=a===null?Math.max(0,size-b):a,end=a===null||b===null?size-1:Math.min(b,size-1);
 return start<size&&end>=start?{offset:start,length:end-start+1}:null;
}
export const validAudioSize=size=>Number.isSafeInteger(size)&&size>0;
const approved=approvedAudioMetadata;
const headers={'content-type':'audio/mpeg','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin','accept-ranges':'bytes'};
export async function onRequestGet(context){
 const gate=await access(context);
 if(gate.status!==200)return gate;
 const decision=await gate.json();
 if(decision.entitled!==true||decision.available!==true)return reply({ok:false,reason:'access_denied'},403);
 const id=new URL(context.request.url).searchParams.get('id')||'';
 if(!validSessionId(id))return reply({ok:false,reason:'invalid_session'},400);
 const store=context.env.WELLBEING_PRIVATE;
 if(!store||typeof store.get!=='function')return reply({ok:false,reason:'audio_unavailable'},503);
 try{
  if(!await publishedSession(store,id))return reply({ok:false,reason:'audio_unavailable'},404);
  const key='approved/audio/'+id+'.mp3';
  const range=context.request.headers.get('Range');
  if(range!==null){
   if(typeof store.head!=='function')return reply({ok:false,reason:'audio_unavailable'},503);
   const meta=await store.head(key);
   if(!meta)return reply({ok:false,reason:'audio_unavailable'},404);
   if(!approved(meta)||!meta.etag||!validAudioSize(meta.size))return reply({ok:false,reason:'audio_unavailable'},503);
   const part=parseAudioRange(range,meta.size);
   if(!part)return new Response(null,{status:416,headers:{...headers,'content-range':'bytes */'+meta.size}});
   const object=await store.get(key,{range:part,onlyIf:{etagMatches:meta.etag}});
   if(!approved(object)||!object.body||object.etag!==meta.etag||object.range?.offset!==part.offset||object.range?.length!==part.length)return reply({ok:false,reason:'audio_unavailable'},503);
   return new Response(object.body,{status:206,headers:{...headers,'content-range':`bytes ${part.offset}-${part.offset+part.length-1}/${meta.size}`,'content-length':String(part.length)}});
  }
  const object=await store.get(key);
  if(!object)return reply({ok:false,reason:'audio_unavailable'},404);
  if(!approved(object)||!object.body||!validAudioSize(object.size))return reply({ok:false,reason:'audio_unavailable'},503);
  return new Response(object.body,{headers:{...headers,'content-length':String(object.size)}});
 }catch{return reply({ok:false,reason:'audio_unavailable'},503)}
}
