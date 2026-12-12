import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCapture} from './reflect-capture.mjs';
function fixture(options={}){let calls=0,stops=0,r,expire;const stream={getTracks:()=>[{stop(){stops++;}}]};class Recorder{constructor(){r=this;this.state='inactive';this.mimeType='audio/webm';}start(){this.state='recording';}stop(){this.state='inactive';}emit(bytes){this.ondataavailable?.({data:new Blob([Uint8Array.from(bytes)])});}done(){this.onstop?.();}}const c=createCapture({mediaDevices:{getUserMedia:async()=>{calls++;return stream;}},Recorder,setTimer:f=>{expire=f;return 1;},clearTimer:()=>{},...options});return {c,stream,rec:()=>r,calls:()=>calls,stops:()=>stops,expire:()=>expire()};}
const start=c=>c.start({consent:true});
test('no explicit consent means no microphone request',async()=>{const f=fixture();await assert.rejects(f.c.start());assert.equal(f.calls(),0);});
test('unsupported API fails closed',async()=>{const f=fixture({Recorder:null});await assert.rejects(start(f.c));assert.equal(f.calls(),0);});
test('record and stop yields exact temporary audio and releases track',async()=>{const f=fixture();await start(f.c);f.rec().emit([1,2]);const p=f.c.stop();f.rec().emit([3]);f.rec().done();const b=await p;assert.deepEqual([...new Uint8Array(await b.arrayBuffer())],[1,2,3]);assert.equal(b.type,'audio/webm');assert.equal(f.stops(),1);assert.deepEqual(f.c.snapshot(),{phase:'idle',bytes:0});});
test('cancel during permission request releases late stream',async()=>{let resolve;const f=fixture({mediaDevices:{getUserMedia:()=>new Promise(r=>resolve=r)}});const p=start(f.c);f.c.cancel();resolve(f.stream);await assert.rejects(p);assert.equal(f.stops(),1);});
test('permission denial returns idle',async()=>{const f=fixture({mediaDevices:{getUserMedia:async()=>{throw Error('denied');}}});await assert.rejects(start(f.c));assert.equal(f.c.snapshot().phase,'idle');});
test('cancel during recording clears retained chunks and tracks',async()=>{const f=fixture();await start(f.c);f.rec().emit([1,2]);f.c.cancel();assert.equal(f.stops(),1);assert.deepEqual(f.c.snapshot(),{phase:'idle',bytes:0});});
test('cancel during stop rejects pending result',async()=>{const f=fixture();await start(f.c);const p=f.c.stop();f.c.cancel();await assert.rejects(p);assert.equal(f.stops(),1);});
test('size ceiling fails closed',async()=>{const f=fixture({maxBytes:2});await start(f.c);f.rec().emit([1,2,3]);assert.equal(f.c.snapshot().phase,'idle');assert.equal(f.stops(),1);});
test('duration ceiling discards and stops tracks',async()=>{const f=fixture();await start(f.c);f.expire();assert.equal(f.c.snapshot().phase,'idle');assert.equal(f.stops(),1);});
test('empty recording rejected',async()=>{const f=fixture();await start(f.c);const p=f.c.stop();f.rec().done();await assert.rejects(p);});
test('recorder error releases tracks and rejects stop',async()=>{const f=fixture();await start(f.c);const p=f.c.stop();f.rec().onerror();await assert.rejects(p);assert.equal(f.stops(),1);});
test('second start denied while recording',async()=>{const f=fixture();await start(f.c);await assert.rejects(start(f.c));assert.equal(f.calls(),1);f.c.cancel();});
