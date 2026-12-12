// Unmounted request handler candidate. Server-only dependencies must be trusted.
import {authorizeReflect} from '../reflect-access-policy.mjs';
import {createD1Adapter} from './adapter.mjs';
import {createRecoveryAdapter} from './recovery-adapter.mjs';
import {queries} from './queries.mjs';
const fields={setup:['operation','vault','record'],create:['operation','entry','envelope'],update:['operation','entry','expected','envelope'],read:['operation','entry'],export:['operation','cursor','limit'],delete:['operation','entry','expected'],restore:['operation']};
const writing=new Set(['setup','create','update']);
const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
async function readBody(request){
 const reader=request.body?.getReader();if(!reader)throw Error('Missing body');const chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>262144){await reader.cancel();throw Error('Body too large');}chunks.push(value);}const buf=new Uint8Array(size);let offset=0;for(const c of chunks){buf.set(c,offset);offset+=c.byteLength;}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buf));}finally{reader.releaseLock();}
}
// Legacy local fixture entry point. Object inequality alone does not establish database isolation.
export function createJournalService({vaultDb,memberDb,origin,authenticate,verifyEntitlement,enabled=false}){
 return buildJournalService({vaultDb,origin,authenticate,verifyEntitlement,enabled:enabled===true&&!!memberDb&&vaultDb!==memberDb});
}
// Staging-only entry point: no member database or credentials are passed to the vault runtime.
// IDs are trusted operator-supplied inventory evidence, NOT proof of actual provider bindings.
// Actual bindings, permissions and private authority transport must be independently verified.
export function createStagingJournalService({vaultDb,origin,authenticate,verifyEntitlement,inventory,enabled=false}={}){
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
 const ids=[inventory?.vaultId,inventory?.memberId,inventory?.referenceId];
 const approved=inventory?.environment==='staging'&&inventory?.vaultName==='kindelora-reflect-staging'&&ids.every(uuid)&&new Set(ids).size===3;
 return buildJournalService({vaultDb,origin,authenticate,verifyEntitlement,enabled:enabled===true&&approved});
}
function buildJournalService({vaultDb,origin,authenticate,verifyEntitlement,enabled}){
 return async function handle(request){
  if(enabled!==true||typeof vaultDb?.prepare!=='function'||typeof authenticate!=='function'||typeof verifyEntitlement!=='function')return reply(503,{error:'Unavailable'});
  try{const u=new URL(request.url);if(u.origin!==origin||u.pathname!=='/api/journal'||u.search||!origin.startsWith('https://'))return reply(404,{error:'Unavailable'});
   if(request.method!=='POST')return reply(405,{error:'Unavailable'});
   if(request.headers.get('origin')!==origin||request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return reply(403,{error:'Unavailable'});
   const principal=await authenticate(request);const base={principal,releaseApproved:true,owner:principal?.id,operation:'read'};
   if(!authorizeReflect(base).allowed)return reply(401,{error:'Unavailable'});
   let body;try{body=await readBody(request);}catch{return reply(400,{error:'Invalid request'});}
   const op=body?.operation;if(!Object.hasOwn(fields,op)||Object.keys(body).sort().join(',')!==[...fields[op]].sort().join(','))return reply(400,{error:'Invalid request'});
   if(op==='update'&&(!Number.isSafeInteger(body.expected)||body.expected<1))return reply(400,{error:'Invalid request'});
   const entitlement=writing.has(op)?await verifyEntitlement(principal.id):null;
   const recovery=createRecoveryAdapter({db:vaultDb,subject:principal.id,enabled:true});
   const current=await recovery.read();
   // An identical initial setup retry is treated as an update permission check, never a replacement.
   const gate=authorizeReflect({principal,operation:op==='setup'&&current?'update':op,owner:current?principal.id:null,entitlement,releaseApproved:true});
   if(!gate.allowed)return reply(403,{error:'Unavailable'});
   // Recheck authentication after entitlement/storage awaits, before touching entry data.
   const fresh=await authenticate(request);
   if(fresh?.id!==principal.id||!authorizeReflect({...base,principal:fresh}).allowed)return reply(401,{error:'Unavailable'});
   const journal=createD1Adapter({db:vaultDb,subject:gate.subject,enabled:true,queries});
   let result;
   switch(op){case 'setup':result=await recovery.create(body.vault,body.record);break;case 'restore':result=current;break;case 'create':result=await journal.save(body.entry,0,body.envelope);break;case 'update':result=await journal.save(body.entry,body.expected,body.envelope);break;case 'read':result=await journal.read(body.entry);break;case 'export':result=await journal.list(body.cursor,body.limit);break;case 'delete':result=await journal.remove(body.entry,body.expected);break;}
   return reply(200,{result});
  }catch{return reply(503,{error:'Unavailable'});}
 };
}
