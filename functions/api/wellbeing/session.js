import {validSessionId,MAX_SESSIONS,categories,categoryOf} from '../../../wellbeing/catalogue-policy.mjs';
// Private, read-only session delivery. Never fall back to public draft scripts.
import {onRequestGet as access} from './access.js';
import {approvedSession,publishedSession} from './catalogue.js';
import {reply} from '../member/_auth.js';
export async function onRequestGet(context){
 const gate=await access(context);
 if(gate.status!==200)return gate;
 const decision=await gate.json();
 if(decision.entitled!==true||decision.available!==true)return reply({ok:false,reason:'access_denied'},403);
 const id=new URL(context.request.url).searchParams.get('id')||'';
 if(!validSessionId(id))return reply({ok:false,reason:'invalid_session'},400);
 const store=context.env.WELLBEING_PRIVATE;
 if(!store||typeof store.get!=='function')return reply({ok:false,reason:'content_unavailable'},503);
 try{
  const published=await publishedSession(store,id);
  if(!published)return reply({ok:false,reason:'session_unavailable'},404);
  const object=await store.get('approved/sessions/'+id+'.json');
  if(!object)return reply({ok:false,reason:'session_unavailable'},404);
  const data=await object.json();
  if(!approvedSession(data,published))return reply({ok:false,reason:'content_unavailable'},503);
  return reply({ok:true,session:{id,title:data.title,duration:data.duration,cues:data.cues,...(data.mode==='recorded'?{mode:data.mode,creator:data.creator,attribution:data.attribution}:{})} },200,{'cache-control':'private, no-store','vary':'Cookie'});
 }catch{return reply({ok:false,reason:'content_unavailable'},503)}
}
