// Isolated asynchronous client candidate; no production identity or browser route.
import {provisionRecovery,recoverKey} from '../reflect-recovery.mjs';
import {sealApprovedEntry,openEntry} from '../reflect-vault-envelope.mjs';
import {start,transition} from '../reflect-review-prototype.mjs';
import {datedId,validDay,encodeDated,decodeEntry} from './timeline.mjs';
import {sealRecording,openRecording} from './recording-envelope.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export function createJournalClient({account,transport,active,recordings}){
 if(!id(account)||typeof transport!=='function'||typeof active!=='function')throw Error('Unavailable');
 let key=null,draft=null,entry=null,day=null,pending=null,setup=null,busy=false,generation=0,controller=null;
 const state=()=>({locked:!key,busy,phase:pending?'retry':draft?.phase??(setup?'setup':'idle'),day});
 function lock(){generation++;controller?.abort();key=null;draft=null;entry=null;day=null;pending=null;setup=null;}
 function check(g){if(g!==generation||active()!==account){lock();throw Error('Session changed');}}
 function ready(){check(generation);if(busy)throw Error('Operation in progress');}
 function editReady(){ready();if(!key||!draft||pending)throw Error('Draft unavailable');}
 async function run(fn){ready();busy=true;const g=generation,c=new AbortController();controller=c;try{return await fn(g,c.signal);}finally{busy=false;controller=null;}}
 async function call(body,g,signal){check(g);const response=await transport(body,signal);check(g);if(response?.status===401||response?.status===403){lock();throw Error('Access unavailable');}if(response?.status!==200)throw Error('Request not confirmed');const payload=await response.json();check(g);if(!payload||!Object.hasOwn(payload,'result'))throw Error('Invalid response');return payload.result;}
 function recordingReady(record,op){if(!key||draft||pending||!id(record)||typeof recordings?.[op]!=='function')throw Error('Recording unavailable');}
 return Object.freeze({state,lock,
  async saveRecording(record,{text,audio}={},confirmed=false,externalSignal){return run(async(g,s)=>{recordingReady(record,'create');if(confirmed!==true||externalSignal?.aborted)throw Error('Approval required');const envelope=await sealRecording(key,account,record,{text,audio,approved:true});check(g);if(externalSignal?.aborted)throw Error('Recording cancelled');const result=await recordings.create(record,envelope,externalSignal?AbortSignal.any([s,externalSignal]):s);check(g);if(externalSignal?.aborted||result?.created!==true)throw Error('Recording not confirmed');return {record,created:true};});},
  async listRecordings(cursor='',limit=10){return run(async(g,s)=>{if(!key||draft||pending||typeof recordings?.list!=='function'||(cursor!==''&&!id(cursor))||!Number.isSafeInteger(limit)||limit<1||limit>20)throw Error('Archive unavailable');const page=await recordings.list(cursor,limit,s);check(g);if(!Array.isArray(page?.ids)||page.ids.length>limit||page.ids.some((x,i)=>!id(x)||x<=(i?page.ids[i-1]:cursor))||!(page.nextCursor===null||page.ids.length===limit&&page.nextCursor===page.ids.at(-1)))throw Error('Invalid archive page');return {ids:[...page.ids],nextCursor:page.nextCursor};});},
  async readRecording(record){return run(async(g,s)=>{recordingReady(record,'read');const e=await recordings.read(record,s);check(g);if(e===null)return null;const result=await openRecording(key,account,record,e);try{check(g);return result;}catch(e){result.audio.fill(0);throw e;}});},
  async deleteRecording(record,confirmed=false){return run(async(g,s)=>{recordingReady(record,'remove');if(confirmed!==true)throw Error('Confirmation required');const result=await recordings.remove(record,s);check(g);if(result?.deleted!==true)throw Error('Deletion not confirmed');return result;});},
  async beginSetup(vault){return run(async g=>{if(key||setup||!id(vault))throw Error('Setup unavailable');const p=await provisionRecovery(account,vault,1);try{check(g);setup={vault,record:p.record};return p.secret;}catch(e){p.secret.fill(0);throw e;}});},
  async confirmSetup(secret){return run(async(g,s)=>{if(!setup||key)throw Error('Setup unavailable');const p=setup,k=await recoverKey(secret,account,p.vault,1,p.record);check(g);const r=await call({operation:'setup',vault:p.vault,record:p.record},g,s);if(r?.created!==true||typeof r.replayed!=='boolean')throw Error('Setup not confirmed');setup=null;key=k;});},
  async restore(secret){return run(async(g,s)=>{if(key||setup)throw Error('Restore unavailable');const r=await call({operation:'restore'},g,s);const k=await recoverKey(secret,account,r?.vault,r?.epoch,r?.record);check(g);key=k;});},
  begin(entryId){ready();if(!key||draft||pending||!id(entryId)||datedId(entryId))throw Error('Draft unavailable');entry=entryId;day=null;draft=start();},
  beginDated(value){ready();if(!key||draft||pending||!validDay(value))throw Error('Draft unavailable');entry='d2_'+crypto.randomUUID();day=value;draft=start();return entry;},
  edit(text){editReady();if(day!==null)encodeDated(day,text);draft=transition(draft,{type:'edit',text});return draft.revision;},
  review(){editReady();draft=transition(draft,{type:'review',revision:draft.revision,method:'read',completed:true});return draft.text;},
  approve(confirmed){editReady();draft=transition(draft,{type:'approve',revision:draft.revision,confirmed});},
  discard(){editReady();draft=null;entry=null;day=null;},
  async save(){return run(async(g,s)=>{if(!key||(!pending&&draft?.phase!=='approved'))throw Error('Approval required');if(!pending){const e=await sealApprovedEntry(key,account,entry,day===null?draft:{...draft,text:encodeDated(day,draft.text)});check(g);pending={operation:'create',entry,envelope:e};draft=null;}const p=pending,r=await call(p,g,s);if(r?.revision!==p.envelope.revision||typeof r.replayed!=='boolean')throw Error('Save not confirmed');pending=null;entry=null;day=null;return r;});},
  async read(entryId){return run(async(g,s)=>{if(!key||draft||pending||!id(entryId))throw Error('Read unavailable');const e=await call({operation:'read',entry:entryId},g,s);if(e===null)return null;const text=await openEntry(key,account,entryId,e.revision,e);check(g);return decodeEntry(entryId,text).text;});},
  async list(cursor='',limit=10){return run(async(g,s)=>{if(!key||draft||pending||(cursor!==''&&!id(cursor))||!Number.isSafeInteger(limit)||limit<1||limit>10)throw Error('List unavailable');const page=await call({operation:'export',cursor,limit},g,s);if(!Array.isArray(page)||page.length>limit)throw Error('Invalid page');const entries=[];let prior=cursor;for(const row of page){if(!id(row?.entry)||row.entry<=prior)throw Error('Invalid page');prior=row.entry;const text=await openEntry(key,account,row.entry,row.envelope?.revision,row.envelope);check(g);entries.push(decodeEntry(row.entry,text));}return {entries,nextCursor:page.length===limit?prior:null};});}
 });
}
