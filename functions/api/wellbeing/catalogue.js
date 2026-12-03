import {validRecordedSession} from '../../../wellbeing/recorded-session.mjs';
import {validSessionId,MAX_SESSIONS,categories,categoryOf} from '../../../wellbeing/catalogue-policy.mjs';
import {onRequestGet as access} from './access.js';
import {reply} from '../member/_auth.js';
import {createNarrationTimeline} from '../../../wellbeing/narration-timeline.mjs';
export function approvedSession(data,s){
 if(typeof s?.title!=='string'||!s.title.trim()||s.title.length>120||!Number.isInteger(s.duration)||s.duration<1||s.duration>3600||data?.approved!==true||data.id!==s.id||data.title!==s.title||data.duration!==s.duration||!Array.isArray(data.cues))return false;
 try{if(data.mode==='recorded')return validRecordedSession(data);if(categoryOf(s.id)==='soundscapes'&&data.cues.length===0)return true;createNarrationTimeline(data);return true;}catch{return false;}
}

export async function onRequestGet(context){
 const gate=await access(context);
 if(gate.status!==200)return gate;
 const decision=await gate.json();
 if(decision.entitled!==true||decision.available!==true)return reply({ok:false},403);
 const store=context.env.WELLBEING_PRIVATE;
 try{
  const object=await store.get('approved/catalogue.json');
  if(!object)return reply({ok:false},503);
  const data=await object.json();
  if(data?.approved!==true||!Array.isArray(data.sessions)||data.sessions.length>MAX_SESSIONS)return reply({ok:false},503);
  const seen=new Set(),sessions=[];
  const category=new URL(context.request.url).searchParams.get('category');
  if(category!==null&&!Object.hasOwn(categories,category))return reply({ok:false},400);
  if(category===null&&data.sessions.length>15)return reply({ok:false,reason:'category_required'},400);
  for(const s of data.sessions){
   if(!validSessionId(s?.id)||typeof s.id!=='string'||seen.has(s.id)||s.approved!==true||typeof s.title!=='string'||!s.title.trim()||s.title.length>120||!Number.isInteger(s.duration)||s.duration<1||s.duration>3600)return reply({ok:false},503);
   seen.add(s.id);
  }
  for(const s of data.sessions){
   if(category!==null&&categoryOf(s.id)!==category)continue;
   const [session,audio]=await Promise.all([store.get('approved/sessions/'+s.id+'.json'),store.head('approved/audio/'+s.id+'.mp3')]);
   if(!session||!audio||audio.customMetadata?.approved!=='true'||audio.customMetadata?.commercialRightsVerified!=='true'||audio.httpMetadata?.contentType!=='audio/mpeg'||!Number.isSafeInteger(audio.size)||audio.size<=0)continue;
   if(!approvedSession(await session.json(),s))continue;
   sessions.push({id:s.id,title:s.title,duration:s.duration});
  }
  return reply({ok:true,sessions},200,{'cache-control':'private, no-store','vary':'Cookie'});
 }catch{return reply({ok:false},503)}
}
