import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('./member-entry.mjs',import.meta.url),'utf8');
function fixture(){
 const listeners={},pending=[];
 const entry={hidden:true,style:{display:'none',setProperty(k,v){this[k]=v},removeProperty(k){delete this[k]}}};
 const document={hidden:false,getElementById(id){return id==='wellbeing-member-entry'?entry:{addEventListener(e,fn){listeners[id+e]=fn}}},addEventListener(e,fn){listeners[e]=fn}};
 const window={addEventListener(e,fn){listeners[e]=fn}};
 vm.runInNewContext(source,{document,window,fetch:(url,opts)=>{assert.equal(url,'/api/wellbeing/access');assert.equal(opts.cache,'no-store');assert.equal(opts.credentials,'same-origin');return new Promise(resolve=>pending.push(resolve));}});
 return {entry,document,listeners,pending};
}
const allowed={available:true,entitled:true};
async function respond(f,data=allowed,ok=true){f.pending.shift()({ok,json:async()=>data});await new Promise(resolve=>setImmediate(resolve));}
test('only explicit successful entitlement reveals navigation',async()=>{
 for(const [data,ok,hidden] of [[allowed,true,false],[{available:true,entitled:false},true,true],[{available:false,entitled:true},true,true],[allowed,false,true]]){
 const f=fixture();await respond(f,data,ok);assert.equal(f.entry.hidden,hidden);
 }
});
test('signout and pagehide invalidate in-flight access checks',async()=>{
 for(const event of ['logoutclick','signoutclick','pagehide']){
 const f=fixture();f.listeners[event]();await respond(f);assert.equal(f.entry.hidden,true);assert.equal(f.entry.style.display,'none');
 }
});
test('visibility restoration rechecks entitlement and ignores stale results',async()=>{
 const f=fixture();f.document.hidden=true;f.listeners.visibilitychange();f.document.hidden=false;f.listeners.visibilitychange();
 await respond(f);assert.equal(f.entry.hidden,true);
 await respond(f,{available:true,entitled:false});assert.equal(f.entry.hidden,true);
 f.listeners.pageshow();await respond(f);assert.equal(f.entry.hidden,false);
});
