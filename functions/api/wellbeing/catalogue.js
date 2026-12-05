import {approvedAudioMetadata} from '../../../wellbeing/approved-audio-metadata.mjs';
import {validRecordedSession} from '../../../wellbeing/recorded-session.mjs';
import {validSessionId,MAX_SESSIONS,categories,categoryOf} from '../../../wellbeing/catalogue-policy.mjs';
import {onRequestGet as access} from './access.js';
import {reply} from '../member/_auth.js';
import {createNarrationTimeline} from '../../../wellbeing/narration-timeline.mjs';
export function approvedSession(data,s){
 if(typeof s?.title!=='string'||!s.title.trim()||s.title.length>120||!Number.isInteger(s.duration)||s.duration<1||s.duration>3600||data?.approved!==true||data.id!==s.id||data.title!==s.title||data.duration!==s.duration||!Array.isArray(data.cues))return false;
 try{if(data.mode==='recorded')return validRecordedSession(data);if(categoryOf(s.id)==='soundscapes'&&data.cues.length===0)return true;createNarrationTimeline(data);return true;}catch{return false;}
}

// The catalogue is the atomic publication boundary. A staged approved object alone
// never authorizes delivery, including a guessed URL or post-rollback request.
export async function readPublishedCatalogue(store){
 if(!store||typeof store.get!=='function')throw new Error('catalogue_unavailable');
 const object=await store.get('approved/catalogue.json');
 if(!object)throw new Error('catalogue_unavailable');
 const data=await object.json();
 if(data?.approved!==true||!Array.isArray(data.sessions)||data.sessions.length>MAX_SESSIONS)throw new Error('invalid_catalogue');
 const seen=new Set();
 for(const s of data.sessions){
  if(!validSessionId(s?.id)||seen.has(s.id)||s.approved!==true||typeof s.title!=='string'||!s.title.trim()||s.title.length>120||!Number.isInteger(s.duration)||s.duration<1||s.duration>3600)throw new Error('invalid_catalogue');
  seen.add(s.id);
 }
 return data.sessions;
}
export async function publishedSession(store,id){
 return (await readPublishedCatalogue(store)).find(s=>s.id===id)||null;
}

export async function onRequestGet(context){
 const gate=await access(context);
 if(gate.status!==200)return gate;
 const decision=await gate.json();
 if(decision.entitled!==true||decision.available!==true)return reply({ok:false},403);
 const store=context.env.WELLBEING_PRIVATE;
 try{
  const published=await readPublishedCatalogue(store),sessions=[];
  const category=new URL(context.request.url).searchParams.get('category');
  if(category!==null&&!Object.hasOwn(categories,category))return reply({ok:false},400);
  if(category===null&&published.length>15)return reply({ok:false,reason:'category_required'},400);
  for(const s of published){
   if(category!==null&&categoryOf(s.id)!==category)continue;
   const [session,audio]=await Promise.all([store.get('approved/sessions/'+s.id+'.json'),store.head('approved/audio/'+s.id+'.mp3')]);
   if(!session||!audio||!approvedAudioMetadata(audio)||!Number.isSafeInteger(audio.size)||audio.size<=0)continue;
   if(!approvedSession(await session.json(),s))continue;
   sessions.push({id:s.id,title:s.title,duration:s.duration});
  }
  return reply({ok:true,sessions},200,{'cache-control':'private, no-store','vary':'Cookie'});
 }catch{return reply({ok:false},503)}
}
