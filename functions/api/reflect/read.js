// A bodyless POST lets the browser send Origin on private reads. Both
// handlers enforce the existing exact origin, membership and ownership checks.
import {onRequestGet as vault} from './vault.js';
import {onRequestGet as entries} from './entries.js';
import {reply} from '../member/_auth.js';

// Pages may represent a zero-byte POST with a stream. Require actual EOF,
// even when the sender claims zero bytes. Never buffer a request payload.
async function emptyRead(request){
 const length=request.headers.get('content-length');
 if(request.bodyUsed||request.headers.has('transfer-encoding')||
    (length!==null&&length!=='0'))return false;
 if(request.body===null)return true;
 let reader;
 try{
  reader=request.body.getReader();
  const {done}=await reader.read();
  if(!done)reader.cancel().catch(()=>{});
  return done===true;
 }catch{return false}
 finally{reader?.releaseLock()}
}

export async function onRequestPost(context){
 const {request}=context;
 const target=request.headers.get('x-reflect-read');
 if(new URL(request.url).search||!['vault','entries'].includes(target)||!await emptyRead(request)){
  return reply({error:'invalid_read'},400,{'cache-control':'private, no-store'});
 }
 return target==='vault'?vault(context):entries(context);
}
