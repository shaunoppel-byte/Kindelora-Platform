import test from 'node:test';
import assert from 'node:assert/strict';
import {serveSample,SAMPLE_KEY} from '../functions/api/public/seren-sample.js';
const bytes=new Uint8Array([1,2,3,4,5]);
const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
const meta={etag:'exact',size:5,httpMetadata:{contentType:'audio/mpeg'},customMetadata:{approved:'true',commercialrightsverified:'true',publicsample:'true'}};
function env(m=meta){return {WELLBEING_PRIVATE:{head:async k=>{assert.equal(k,SAMPLE_KEY);return m;},get:async k=>{assert.equal(k,SAMPLE_KEY);return {...m,arrayBuffer:async()=>bytes.buffer};}}};}
const req=(method='GET',headers={},query='')=>new Request('https://kindelora.pages.dev/api/public/seren-sample'+query,{method,headers});
test('only designated public copy, exact hash, GET HEAD and range',async()=>{let r=await serveSample({request:req(),env:env()},hash);assert.equal(r.status,200);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),bytes);r=await serveSample({request:req('HEAD'),env:env()},hash);assert.equal(r.status,200);assert.equal((await r.arrayBuffer()).byteLength,0);r=await serveSample({request:req('GET',{Range:'bytes=1-2'}),env:env()},hash);assert.equal(r.status,206);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),new Uint8Array([2,3]));});
test('missing publication metadata, mismatched digest, missing copy and arbitrary query fail closed',async()=>{for(const context of [{request:req(),env:{}},{request:req(),env:env({...meta,customMetadata:{approved:'true',commercialrightsverified:'true'}})},{request:req(),env:env(null)}])assert.equal((await serveSample(context,hash)).status,503);assert.equal((await serveSample({request:req(),env:env()},'0'.repeat(64))).status,503);assert.equal((await serveSample({request:req('GET',{},'?id=sleep-01'),env:env()},hash)).status,400);});
