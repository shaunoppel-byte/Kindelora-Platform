import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
const origin='https://kindelora.pages.dev';
function worker(){
 const events={},lookups=[],removed=[],network=[];
 const legacy=['/wellbeing/reflect-journal','/assets/js/reflect-journal.js?v=old',
  '/assets/css/reflect-journal.css','/api/reflect/entries','/index.html'];
 const cache={
  keys:async()=>legacy.map(path=>new Request(origin+path)),
  delete:async req=>{removed.push(new URL(req.url).pathname);return true;},
  match:async req=>{lookups.push(req);return new Response(req==='/offline.html'?'Offline':'Stale copy');}
 };
 const self={location:{origin},clients:{claim:async()=>{}},addEventListener:(name,fn)=>{events[name]=fn;}};
 const caches={keys:async()=>[],open:async()=>cache};
 const fetch=async(req,opts)=>{network.push(opts?.cache);throw Error('Offline');};
 runInNewContext(source,{self,caches,URL,fetch,Response,Promise});
 return {network,lookups,removed,activate(){
  let task;events.activate({waitUntil:p=>{task=p;}});return task;
 },request(path,mode='cors',method='GET'){
  let response;
  events.fetch({request:{url:origin+path,method,mode,headers:new Headers()},respondWith:p=>{response=p;}});
  return response;
 }};
}

test('journal navigation and resources never return stale content offline',async()=>{
 const w=worker();
 for(const path of ['/wellbeing/reflect-journal.html','/wellbeing/reflect-journal']){
  const res=await w.request(path,'navigate');
  assert.equal(res.status,503);
  assert.equal(await res.text(),'Offline');
 }
 for(const path of ['/assets/js/reflect-journal.js?v=old','/assets/css/reflect-journal.css','/api/reflect/vault','/api/reflect/entries','/assets/js/%72eflect-journal.js']){
  const res=await w.request(path);
  assert.equal(res.status,503);
  assert.equal(res.headers.get('cache-control'),'no-store');
  assert.doesNotMatch(await res.text(),/Stale copy/);
 }
 assert.deepEqual(w.lookups,['/offline.html','/offline.html']);
 assert.deepEqual(w.network,Array(7).fill('no-store'));
});

test('worker activation removes journal remnants without evicting the public homepage',async()=>{
 const w=worker();
 await w.activate();
 assert.deepEqual(w.removed.sort(),['/api/reflect/entries','/assets/css/reflect-journal.css','/assets/js/reflect-journal.js','/wellbeing/reflect-journal']);
});

test('worker never replays private writes or intercepts bodyless POST reads',()=>{
 const w=worker();
 for(const method of ['POST','PUT','DELETE']){
  assert.equal(w.request('/api/reflect/read','cors',method),undefined);
 }
 assert.equal(w.network.length,0);
});
