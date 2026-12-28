import {reply} from '../member/_auth.js';
import {approvedAudioMetadata} from '../../../wellbeing/approved-audio-metadata.mjs';
import {parseAudioRange} from '../wellbeing/audio.js';
import {podcastReleases,publicPodcastCatalogue} from '../../../wellbeing/podcast-public-catalogue.mjs';
const MAX=8_000_000;
const unavailable=()=>reply({ok:false,reason:'podcast_unavailable'},503);
export async function servePodcast({request,env},records=podcastReleases){
 try{
 const query=new URL(request.url).searchParams;
 if([...query.keys()].length!==1||!query.has('id'))return reply({ok:false},400);
 const id=query.get('id');
 if(!publicPodcastCatalogue(records).some(r=>r.id===id))return reply({ok:false},404);
 const record=records.find(r=>r.id===id),key='public-podcasts/'+id+'.mp3',expectedHash=record.sha256;
 const store=env.WELLBEING_PRIVATE;
 if(!store||typeof store.head!=='function'||typeof store.get!=='function')return unavailable();
 const meta=await store.head(key);
 if(!approvedAudioMetadata(meta)||meta.customMetadata.publicsample!=='true'||!meta.etag||!Number.isSafeInteger(meta.size)||meta.size<1||meta.size>MAX||meta.size!==record.bytes)return unavailable();
 const object=await store.get(key,{onlyIf:{etagMatches:meta.etag}});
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
export const onRequestGet=context=>servePodcast(context);
export const onRequestHead=context=>servePodcast(context);
export const onRequest=()=>reply({ok:false},405,{allow:'GET, HEAD'});
