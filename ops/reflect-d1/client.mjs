// Isolated asynchronous client candidate; no production identity or browser route.
import {provisionRecovery,recoverKey} from '../reflect-recovery.mjs';
import {sealApprovedEntry,openEntry} from '../reflect-vault-envelope.mjs';
import {start,transition} from '../reflect-review-prototype.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export function createJournalClient({account,transport,active}){
 if(!id(account)||typeof transport!=='function'||typeof active!=='function')throw Error('Unavailable');
 let key=null,draft=null,entry=null,pending=null,setup=null,busy=false,generation=0,controller=null;
 const state=()=>({locked:!key,busy,phase:pending?'retry':draft?.phase??(setup?'setup':'idle')});
 function lock(){generation++;controller?.abort();key=null;draft=null;entry=null;pending=null;setup=null;}
 function check(g){if(g!==generation||active()!==account){lock();throw Error('Session changed');}}
 function ready(){check(generation);if(busy)throw Error('Operation in progress');}
 function editReady(){ready();if(!key||!draft||pending)throw Error('Draft unavailable');}
 async function run(fn){ready();busy=true;const g=generation,c=new AbortController();controller=c;try{return await fn(g,c.signal);}finally{busy=false;controller=null;}}
 async function call(body,g,signal){check(g);const response=await transport(body,signal);check(g);if(response?.status===401||response?.status===403){lock();throw Error('Access unavailable');}if(response?.status!==200)throw Error('Request not confirmed');const payload=await response.json();check(g);if(!payload||!Object.hasOwn(payload,'result'))throw Error('Invalid response');return payload.result;}
 return Object.freeze({state,lock,
  async beginSetup(vault){return run(async g=>{if(key||setup||!id(vault))throw Error('Setup unavailable');const p=await provisionRecovery(account,vault,1);try{check(g);setup={vault,record:p.record};return p.secret;}catch(e){p.secret.fill(0);throw e;}});},
  async confirmSetup(secret){return run(async(g,s)=>{if(!setup||key)throw Error('Setup unavailable');const p=setup,k=await recoverKey(secret,account,p.vault,1,p.record);check(g);const r=await call({operation:'setup',vault:p.vault,record:p.record},g,s);if(r?.created!==true||typeof r.replayed!=='boolean')throw Error('Setup not confirmed');setup=null;key=k;});},
  async restore(secret){return run(async(g,s)=>{if(key||setup)throw Error('Restore unavailable');const r=await call({operation:'restore'},g,s);const k=await recoverKey(secret,account,r?.vault,r?.epoch,r?.record);check(g);key=k;});},
  begin(entryId){ready();if(!key||draft||pending||!id(entryId))throw Error('Draft unavailable');entry=entryId;draft=start();},
  edit(text){editReady();draft=transition(draft,{type:'edit',text});return draft.revision;},
  review(){editReady();draft=transition(draft,{type:'review',revision:draft.revision,method:'read',completed:true});return draft.text;},
  approve(confirmed){editReady();draft=transition(draft,{type:'approve',revision:draft.revision,confirmed});},
  discard(){editReady();draft=null;entry=null;},
  async save(){return run(async(g,s)=>{if(!key||(!pending&&draft?.phase!=='approved'))throw Error('Approval required');if(!pending){const e=await sealApprovedEntry(key,account,entry,draft);check(g);pending={operation:'create',entry,envelope:e};draft=null;}const p=pending,r=await call(p,g,s);if(r?.revision!==p.envelope.revision||typeof r.replayed!=='boolean')throw Error('Save not confirmed');pending=null;entry=null;return r;});},
  async read(entryId){return run(async(g,s)=>{if(!key||draft||pending||!id(entryId))throw Error('Read unavailable');const e=await call({operation:'read',entry:entryId},g,s);if(e===null)return null;const text=await openEntry(key,account,entryId,e.revision,e);check(g);return text;});}
 });
}
