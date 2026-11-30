// Authenticated private SEREN audio. No public URL or fallback.
import {onRequestGet as access} from './access.js';
import {reply} from '../member/_auth.js';
export async function onRequestGet(context){
 const gate=await access(context);
 if(gate.status!==200)return gate;
 const decision=await gate.json();
 if(decision.entitled!==true||decision.available!==true)return reply({ok:false,reason:'access_denied'},403);
 const id=new URL(context.request.url).searchParams.get('id')||'';
 if(!/^(?:breathe-(?:0[1-9]|10)|(?:sleep|reset)-(?:0[1-9]|1[0-5]))$/.test(id))return reply({ok:false,reason:'invalid_session'},400);
 const store=context.env.WELLBEING_PRIVATE;
 if(!store||typeof store.get!=='function')return reply({ok:false,reason:'audio_unavailable'},503);
 try{
  const object=await store.get('approved/audio/'+id+'.mp3');
  if(!object)return reply({ok:false,reason:'audio_unavailable'},404);
  if(object.customMetadata?.approved!=='true'||object.customMetadata?.commercialRightsVerified!=='true'||object.httpMetadata?.contentType!=='audio/mpeg'||!object.body)return reply({ok:false,reason:'audio_unavailable'},503);
  return new Response(object.body,{headers:{'content-type':'audio/mpeg','cache-control':'private, no-store','vary':'Cookie','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin','accept-ranges':'none'}});
 }catch{return reply({ok:false,reason:'audio_unavailable'},503)}
}
