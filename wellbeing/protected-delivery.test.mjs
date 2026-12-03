import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet as audio} from '../functions/api/wellbeing/audio.js';
import {onRequestGet as session} from '../functions/api/wellbeing/session.js';
const bytes=Uint8Array.from([1,2,3,4,5,6]);
function fixture({entitled=1,rights='true',range,verified=true}={}){
 const reads=[];
 const meta={size:bytes.length,etag:'test-etag',customMetadata:{approved:'true',commercialRightsVerified:rights},httpMetadata:{contentType:'audio/mpeg'}};
 const env={KINDELORA_WELLBEING_RELEASE_APPROVED:'true',MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'x'.repeat(32),
 DB:{prepare(sql){return {bind(){return {async first(){return sql.includes('member_sessions')?(verified?{id:'test-member'}:null):{entitled};}}}}}},
 WELLBEING_PRIVATE:{async head(key){reads.push(key);return meta;},async get(key,options){reads.push(key);if(key.endsWith('.json'))return {json:async()=>({id:'sleep-01',title:'Test story',duration:120,approved:true,mode:'recorded',creator:'Test narrator',attribution:'Test fixture only',cues:[]})};const part=options?.range;return {...meta,range:part,body:part?bytes.slice(part.offset,part.offset+part.length):bytes};}}};
 const headers={cookie:'kindelora_session='+'a'.repeat(64)};if(range)headers.Range=range;
 return {env,reads,request:new Request('https://example.test/api/wellbeing/audio?id=sleep-01',{headers})};
}
test('entitled member receives private full audio and correct seek range',async()=>{
 for(const range of [undefined,'bytes=1-3']){
  const f=fixture({range}),r=await audio(f);
  assert.equal(r.status,range?206:200);assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],range?[2,3,4]:[...bytes]);
  assert.match(r.headers.get('cache-control'),/private, no-store/);
  if(range)assert.equal(r.headers.get('content-range'),'bytes 1-3/6');
 }
});
test('free and unverified members never read audio or session objects',async()=>{
 for(const handler of [audio,session])for(const [opts,status] of [[{entitled:0},403],[{verified:false},401]]){
  const f=fixture(opts);assert.equal((await handler(f)).status,status);assert.deepEqual(f.reads,[]);
 }
});
test('rights rejection and unsatisfiable seek fail closed',async()=>{
 assert.equal((await audio(fixture({rights:'false'}))).status,503);
 assert.equal((await audio(fixture({range:'bytes=99-'}))).status,416);
});
test('recorded session retains original creator in authenticated API',async()=>{
 const r=await session(fixture());assert.equal(r.status,200);assert.equal((await r.json()).session.creator,'Test narrator');
});
