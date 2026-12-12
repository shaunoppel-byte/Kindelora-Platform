// Unmounted Phase 2A HTTP boundary. Server-only trusted dependencies; disabled by default.
import {createSourceHandoff} from './source-handoff.mjs';
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const name='__Host-reflect_session';
const clear=`${name}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0`;
const originOK=x=>{try{return typeof x==='string'&&x.startsWith('https://')&&new URL(x).origin===x;}catch{return false;}};
const reply=(status,data,cookie)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','Pragma':'no-cache','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',...(cookie?{'Set-Cookie':cookie}:{})}});
const deny=(status,cookie)=>reply(status,{error:'Reflection access unavailable'},cookie);
function tokenFrom(request){const values=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(name+'='));if(!values.length)return null;if(values.length!==1||!hex(values[0].slice(name.length+1)))throw Error('Invalid session cookie');return values[0].slice(name.length+1);}
function validRequest(request,origin){const u=new URL(request.url),site=request.headers.get('sec-fetch-site');return u.origin===origin&&!u.search&&request.method==='POST'&&request.headers.get('origin')===origin&&(site===null||site==='same-origin')&&request.headers.get('content-type')?.split(';')[0].trim()==='application/json';}
async function read(request,keys){const reader=request.body?.getReader();if(!reader)throw Error('Missing body');const bytes=new Uint8Array(256);let n=0;try{while(true){const {done,value}=await reader.read();if(done)break;if(n+value.length>bytes.length){await reader.cancel();throw Error('Too large');}bytes.set(value,n);n+=value.length;}const body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n)));if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!==keys.join(',')||keys.some(k=>!hex(body[k])))throw Error('Invalid body');return body;}finally{bytes.fill(0);reader.releaseLock();}}
export function createBoundSourceHandoff({sourceReference,sessions,...options}={}){
 return async(request,env)=>{
  if(options.enabled!==true||typeof sourceReference!=='function'||typeof sessions?.issue!=='function')return deny(503);
  return createSourceHandoff({...options,issueCode:async({subject,challenge,origin})=>{
   const ref=await sourceReference({request,env,subject});
   if(!hex(ref))throw Error('Source session unavailable');
   return sessions.issue({subject,sourceRef:ref,challenge,origin});
  }})(request,env);
 };
}
export function createVaultHttp({origin,sessions,now=Date.now,enabled=false}={}){
 const configured=enabled===true&&originOK(origin)&&['redeem','authenticate','revoke'].every(k=>typeof sessions?.[k]==='function');
 async function authenticate(request){try{if(!configured||!validRequest(request,origin)||new URL(request.url).pathname!=='/api/journal')return null;const token=tokenFrom(request);return token?await sessions.authenticate({token,origin}):null;}catch{return null;}}
 async function handle(request){if(!configured)return deny(503);try{
  const path=new URL(request.url).pathname;if(!['/api/reflect/redeem','/api/reflect/logout'].includes(path))return deny(404);
  if(!validRequest(request,origin))return deny(403);
  if(path==='/api/reflect/logout'){try{await read(request,[]);}catch{return deny(400);}const token=tokenFrom(request);if(token&&await sessions.revoke({token,origin})!==true)return deny(503,clear);return reply(200,{locked:true},clear);}
  let body;try{body=await read(request,['code','verifier']);}catch{return deny(400);}
  // Revoke an existing session before replacement. Never return the bearer token in JSON.
  const previous=tokenFrom(request);if(previous&&await sessions.revoke({token:previous,origin})!==true)return deny(503,clear);
  const result=await sessions.redeem({...body,origin});const t=now();const age=Math.floor((result?.expires-t)/1000);
  if(!hex(result?.token)||!Number.isSafeInteger(t)||!Number.isSafeInteger(result?.expires)||!Number.isSafeInteger(age)||age<1||age>300){if(hex(result?.token))await sessions.revoke({token:result.token,origin});return deny(503,clear);}
  return reply(200,{authenticated:true},`${name}=${result.token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${age}`);
 }catch{return deny(503,clear);}}
 return Object.freeze({handle,authenticate});
}
