// Private, read-only session delivery. Never fall back to public draft scripts.
import {onRequestGet as access} from './access.js';
import {createNarrationTimeline} from '../../../wellbeing/narration-timeline.mjs';
import {reply} from '../member/_auth.js';
export async function onRequestGet(context){
 const gate=await access(context);
 if(gate.status!==200)return gate;
 const decision=await gate.json();
 if(decision.entitled!==true||decision.available!==true)return reply({ok:false,reason:'access_denied'},403);
 const id=new URL(context.request.url).searchParams.get('id')||'';
 if(!/^(?:breathe-(?:0[1-9]|10)|(?:sleep|reset)-(?:0[1-9]|1[0-5]))$/.test(id))return reply({ok:false,reason:'invalid_session'},400);
 const store=context.env.WELLBEING_PRIVATE;
 if(!store||typeof store.get!=='function')return reply({ok:false,reason:'content_unavailable'},503);
 try{
  const object=await store.get('approved/sessions/'+id+'.json');
  if(!object)return reply({ok:false,reason:'session_unavailable'},404);
  const data=await object.json();
  if(data?.id!==id||data?.approved!==true||typeof data.title!=='string'||!Number.isInteger(data.duration)||data.duration<=0||data.duration>3600||!data.title.trim()||data.title.length>120||!Array.isArray(data.cues)||!data.cues.length)return reply({ok:false,reason:'content_unavailable'},503);
  createNarrationTimeline(data);
  return reply({ok:true,session:{id,title:data.title,duration:data.duration,cues:data.cues} },200,{'cache-control':'private, no-store','vary':'Cookie'});
 }catch{return reply({ok:false,reason:'content_unavailable'},503)}
}
