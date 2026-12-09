// Explicit single complimentary sample. Never read arbitrary or premium keys.
import {reply} from '../member/_auth.js';
import {approvedAudioMetadata} from '../../../wellbeing/approved-audio-metadata.mjs';
import {parseAudioRange} from '../wellbeing/audio.js';
export const SAMPLE_KEY='public-samples/one-kind-moment-v1.mp3';
export const SAMPLE_SHA='120c0a1940e91290a45518beeae0524f2a32a1b569de1579d541f097e792ea70';
const MAX=8_000_000;
const unavailable=()=>reply({ok:false,reason:'sample_unavailable'},503);
export async function serveSample({request,env},expectedHash=SAMPLE_SHA){
 try{
 if(new URL(request.url).search)return reply({ok:false},400);
 const store=env.WELLBEING_PRIVATE;
 if(!store||typeof store.head!=='function'||typeof store.get!=='function')return unavailable();
 const meta=await store.head(SAMPLE_KEY);
 if(!approvedAudioMetadata(meta)||meta.customMetadata.publicsample!=='true'||!meta.etag||!Number.isSafeInteger(meta.size)||meta.size<1||meta.size>MAX)return unavailable();
 const object=await store.get(SAMPLE_KEY,{onlyIf:{etagMatches:meta.etag}});
 if(!approvedAudioMetadata(object)||object.customMetadata.publicsample!=='true'||object.etag!==meta.etag||object.size!==meta.size||typeof object.arrayBuffer!=='function')return unavailable();
 const bytes=await object.arrayBuffer();if(bytes.byteLength!==meta.size)return unavailable();
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(digest!==expectedHash)return unavailable();
 const headers={'content-type':'audio/mpeg','cache-control':'no-store','accept-ranges':'bytes','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'};
 const range=request.headers.get('Range');
 if(range!==null){const p=parseAudioRange(range,meta.size);if(!p)return new Response(null,{status:416,headers:{...headers,'content-range':'bytes */'+meta.size}});return new Response(request.method==='HEAD'?null:bytes.slice(p.offset,p.offset+p.length),{status:206,headers:{...headers,'content-length':String(p.length),'content-range':`bytes ${p.offset}-${p.offset+p.length-1}/${meta.size}`}});}
 return new Response(request.method==='HEAD'?null:bytes,{headers:{...headers,'content-length':String(meta.size)}});
 }catch{return unavailable();}
}
export const onRequestGet=context=>serveSample(context);
export const onRequestHead=context=>serveSample(context);
export const onRequest=()=>reply({ok:false},405,{allow:'GET, HEAD'});
