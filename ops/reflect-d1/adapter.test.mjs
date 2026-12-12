import {test} from 'node:test';
import {createD1Adapter} from './adapter.mjs';
async function runTests(createD1Adapter){
 const queries={create:'create',update:'update',read:'read',remove:'remove',export:'export'};
 const results=[];
 const assert=(x,msg='assertion failed')=>{if(!x)throw Error(msg);};
 const rejects=async fn=>{let failed=false;try{await fn();}catch{failed=true;}assert(failed,'expected rejection');};
 const test=async(name,fn)=>{await fn();results.push(name);};
 const e=(revision=1,b=7)=>({version:1,revision,iv:Array(12).fill(b),ciphertext:Array(17).fill(b)});
 function fixture(responses=[]){const calls=[];const db={prepare:sql=>({bind:(...args)=>{calls.push({sql,args});const next=async()=>{if(!responses.length)throw Error('unexpected statement');const r=responses.shift();if(r instanceof Error)throw r;return r;};return {run:next,first:next,all:next};}})};return {db,calls,make:(opts={})=>createD1Adapter({db,subject:'alice',enabled:true,queries,...opts})};}
 const ack=changes=>({success:true,meta:{changes}});
 const row=(revision=1,b=7)=>({revision,iv:e(revision,b).iv,ciphertext:e(revision,b).ciphertext});
 await test('disabled by default and malformed subject denied',async()=>{const f=fixture();await rejects(()=>f.make({enabled:false}));await rejects(()=>f.make({subject:'../bob'}));assert(f.calls.length===0);});
 await test('create binds fixed owner and BLOB views',async()=>{const f=fixture([ack(1)]);const r=await f.make().save('entry',0,e());assert(r.replayed===false&&r.revision===1);const a=f.calls[0].args;assert(a[0]==='alice'&&a[1]==='entry'&&a[3] instanceof Uint8Array&&a[4] instanceof Uint8Array);});
 await test('update binds identical revision in both SQL positions',async()=>{const f=fixture([ack(1)]);await f.make().save('entry',1,e(3));const a=f.calls[0].args;assert(a[0]===3&&a[6]===3&&a[3]==='alice'&&a[5]===1);});
 await test('identical stored envelope reconciles retry',async()=>{const f=fixture([ack(0),row()]);assert((await f.make().save('entry',0,e())).replayed);assert(f.calls[1].args[0]==='alice');});
 await test('same revision different ciphertext is conflict',async()=>{const f=fixture([ack(0),row(1,8)]);await rejects(()=>f.make().save('entry',0,e()));});
 await test('deleted or absent record cannot reconcile',async()=>{const f=fixture([ack(0),null]);await rejects(()=>f.make().save('entry',0,e()));});
 await test('malformed write never reaches database',async()=>{const f=fixture();await rejects(()=>f.make().save('entry',1,e(1)));await rejects(()=>f.make().save('entry',0,{...e(),text:'fiction'}));const sparse=e();delete sparse.iv[0];await rejects(()=>f.make().save('entry',0,sparse));assert(f.calls.length===0);});
 await test('invalid acknowledgement fails closed',async()=>{const f=fixture([{success:false,meta:{changes:1}}]);await rejects(()=>f.make().save('entry',0,e()));});
 await test('read validates BLOB shape',async()=>{const f=fixture([row(),{revision:1,iv:[1],ciphertext:[2]}]);assert((await f.make().read('entry')).revision===1);await rejects(()=>f.make().read('entry'));});
 await test('delete scoped and missing acknowledgement rejected',async()=>{const f=fixture([ack(1),ack(0)]);assert((await f.make().remove('entry',1)).deleted);assert(f.calls[0].args[0]==='alice');await rejects(()=>f.make().remove('entry',1));});
 await test('export bounded and ordered',async()=>{const f=fixture([{success:true,results:[{entry:'b',...row()}]}]);const list=await f.make().list('a',1);assert(list[0].entry==='b'&&f.calls[0].args.join(',')==='alice,a,1');await rejects(()=>f.make().list('',51));assert(f.calls.length===1);});
 await test('unordered export fails closed',async()=>{const f=fixture([{success:true,results:[{entry:'b',...row()},{entry:'a',...row()}]}]);await rejects(()=>f.make().list('',2));});
 return results;
}
test('all 12 simulated D1 adapter contract cases',async()=>{if((await runTests(createD1Adapter)).length!==12)throw Error('Incorrect case count');});
