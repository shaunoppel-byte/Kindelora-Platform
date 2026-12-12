// Test-only browser adapter: simulated account, volatile ciphertext and wrapped record.
import {createRecoverySession} from './reflect-recovery-session.mjs';
import {createWritingController} from './reflect-writing-controller.mjs';
const entries=new Map();let record=null;
const resolvePrincipal=()=>({authenticated:true,accountId:'fictional-member',canWrite:true});
const store={read:(_,id)=>structuredClone(entries.get(id)??null),save:(_,id,expected,e)=>{const old=entries.get(id);if((old?.revision??0)!==expected)throw Error('Conflict');entries.set(id,structuredClone(e));return {revision:e.revision,replayed:false};}};
const recoveryStore={read:()=>structuredClone(record),create:(_,vault,r)=>{if(record)throw Error('Already set up');record={vault,epoch:r.epoch,record:structuredClone(r)};}};
const vault=createRecoverySession({store,recoveryStore,resolvePrincipal,session:'fixture'});
const ui=createWritingController(vault);
const $=id=>document.getElementById(id);
let generation=0, busy=false, latest=null;
function clear(){for(const id of ['secret','draft'])$(id).value='';for(const id of ['recoveryCode','reviewText','savedText'])$(id).textContent='';}
function show(panel){for(const id of ['setup','locked','idle','writing','review','retry'])$(id).hidden=id!==panel&&!(panel==='setup'&&id==='locked');$('start').disabled=panel==='setup';$('restore').disabled=panel==='setup';const target=$(panel).querySelector('button:not([disabled]),textarea,input');target?.focus();}
function lock(){generation++;ui.lock();clear();show('locked');$('status').textContent='Sample locked.';}
function run(fn){return async()=>{if(busy)return;busy=true;const g=generation;try{await fn(()=>g===generation);}catch{if(g===generation)$('status').textContent='Action unavailable. Check your sample and try again.';}finally{busy=false;}};}
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
function parse(){const s=$('secret').value.trim();$('secret').value='';if(!/^[a-f0-9]{64}$/i.test(s))throw Error('Invalid code');return Uint8Array.from(s.match(/../g),x=>parseInt(x,16));}
$('start').onclick=run(async active=>{const s=await vault.beginSetup('sample-vault');try{if(active()){$('recoveryCode').textContent=hex(s);$('status').textContent='Copy this temporary sample code, then re-enter it below.';show('setup');}}finally{s.fill(0);}});
$('confirm').onclick=run(async active=>{const s=parse();try{await vault.confirmSetup(s);if(!active())return;vault.lock();await ui.restore(s);if(active()){clear();show('idle');$('status').textContent='Sample vault ready.';}}finally{s.fill(0);}});
$('restore').onclick=run(async active=>{const s=parse();try{await ui.restore(s);if(active()){clear();show('idle');$('status').textContent='Sample restored.';}}finally{s.fill(0);}});
$('newEntry').onclick=run(async()=>{clear();ui.begin(crypto.randomUUID());$('draft').value='';$('reviewButton').disabled=true;show('writing');});
$('draft').oninput=()=>{try{ui.edit($('draft').value);$('reviewButton').disabled=!$('draft').value.trim();}catch{lock();}};
$('reviewButton').onclick=run(async()=>{$('reviewText').textContent=ui.review();show('review');});
$('edit').onclick=run(async()=>{$('reviewText').textContent='';ui.edit($('draft').value);show('writing');});
$('approve').onclick=run(async active=>{ui.approve(true);try{const result=await ui.save();if(active()){latest=[...entries.keys()].at(-1);clear();show('idle');$('status').textContent='Sample encrypted and saved in this tab.';}}catch(e){if(active()){clear();show('retry');}throw e;}});
$('retrySave').onclick=run(async active=>{await ui.save();if(active()){latest=[...entries.keys()].at(-1);clear();show('idle');$('status').textContent='Sample save confirmed.';}});
$('discard').onclick=run(async()=>{ui.discard();clear();show('idle');$('status').textContent='Sample discarded.';});
$('retrieve').onclick=run(async active=>{if(!latest)return;const result=await ui.read(latest);if(active())$('savedText').textContent=result?.text??'';});
$('lock').onclick=lock;window.addEventListener('pagehide',lock);show('locked');
