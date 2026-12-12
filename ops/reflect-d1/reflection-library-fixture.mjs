// Fictional-only, loopback development harness. Never publish or use real member data.
import {createJournalClient} from './client.mjs';
import {createJournalReview} from './journal-review.mjs';
import {createPeriodSession} from './period-session.mjs';
import {createPeriodAudio} from './period-audio.mjs';
import {createBrowserAudioPlayer} from './period-audio-browser.mjs';
import {mountPeriodReview} from './period-review-ui.mjs';
import {mountPeriodExports} from './period-export-ui.mjs';
import {createReflectionLibrary} from './reflection-library.mjs';
import {mountReflectionLibrary} from './reflection-library-ui.mjs';
if(!['127.0.0.1','localhost'].includes(location.hostname)||!isSecureContext)throw Error('Local fixture only');
const account='fictional',records=new Map(),entries=new Map(),deleted=new Set(),lockListeners=new Set();
let active=account,setup=null;
const check=signal=>{if(active!==account||signal?.aborted)throw Error('Locked');};
const transport=async(body,signal)=>{
 check(signal);let result;
 if(body.operation==='setup'){setup={vault:body.vault,record:body.record};result={created:true,replayed:false};}
 else if(body.operation==='restore'){result={...setup,epoch:1};}
 else if(body.operation==='create'){entries.set(body.entry,body.envelope);result={revision:body.envelope.revision,replayed:false};}
 else if(body.operation==='export'){result=[...entries].sort(([a],[b])=>a<b?-1:1).filter(([id])=>id>body.cursor).slice(0,body.limit).map(([entry,envelope])=>({entry,envelope}));}
 else throw Error('Fixture operation unavailable');
 return {status:200,json:async()=>({result})};
};
const archive={
 async create(id,e,signal){check(signal);if(records.has(id)||deleted.has(id))throw Error('Conflict');records.set(id,structuredClone(e));return {created:true};},
 async list(cursor,limit,signal){check(signal);const ids=[...records.keys()].filter(id=>id>cursor).sort();return {ids:ids.slice(0,limit),nextCursor:ids.length>limit?ids[limit-1]:null};},
 async read(id,signal){check(signal);return records.has(id)?structuredClone(records.get(id)):null;},
 async remove(id,signal){check(signal);if(!records.delete(id))throw Error('Missing recording');deleted.add(id);return {deleted:true};}
};
const client=createJournalClient({account,active:()=>active,transport,recordings:archive});
const secret=await client.beginSetup('fixture');try{await client.confirmSetup(secret);}finally{secret.fill(0);}
for(const [date,value] of [['2026-12-07','Fictional memory: a quiet morning. <script>literal words</script>'],['2026-12-12','Fictional memory: a small victory.']]){
 client.beginDated(date);client.edit(value);client.review();client.approve(true);await client.save();
}
const root=document.getElementById('root'),isUnlocked=()=>active===account&&!client.state().locked;
const model=createJournalReview({client,account,active:()=>active}),session=createPeriodSession({model,isUnlocked});
const exact='My Week in Reflection.\n\nFrom 2026-12-07 to 2026-12-13.\n\nPersonal reflection draft based on selected loaded entries.\n\nFictional approved reflection.';
const audio=createPeriodAudio({session,isUnlocked,archive:client,player:createBrowserAudioPlayer(document.querySelector('#recording')),engine:{approvedLocal:true,licensed:true,async render(text,{signal}){if(text!==exact)throw Error('Only exact fictional sample');const response=await fetch('./fixture-sample.mp3',{signal,cache:'no-store'});if(!response.ok)throw Error('Sample unavailable');return {mime:'audio/mpeg',bytes:new Uint8Array(await response.arrayBuffer())};}}});
const library=createReflectionLibrary({client,account,active:()=>active,isUnlocked,player:createBrowserAudioPlayer(document.querySelector('#library-audio'))});
const view=mountReflectionLibrary(root.querySelector('.reflection-library'),{library,audio,session,isUnlocked,subscribeLock(fn){lockListeners.add(fn);return ()=>lockListeners.delete(fn);}});
const exports=mountPeriodExports(root,{session,audio,isUnlocked,onRecordingReady:()=>view.recordingReady()});
const review=mountPeriodReview(root,{model,session,onApproved:()=>exports.approve()});
function lock(){active=null;try{review.lock();}finally{client.lock();for(const listener of lockListeners)listener();exports.close();audio.close();}}
document.getElementById('lock').addEventListener('click',lock);window.addEventListener('pagehide',lock);document.addEventListener('visibilitychange',()=>{if(document.hidden)lock();});
document.documentElement.dataset.fixtureReady='true';
