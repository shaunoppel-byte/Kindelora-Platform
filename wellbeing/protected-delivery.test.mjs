import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet as audio} from '../functions/api/wellbeing/audio.js';
import {onRequestGet as session} from '../functions/api/wellbeing/session.js';
const bytes=Uint8Array.from([1,2,3,4,5,6]);
function fixture({entitled=1,rights='true',range,verified=true,published=true,malformed=false,detailMismatch=false}={}){
 const reads=[];
 const meta={size:bytes.length,etag:'test-etag',customMetadata:{approved:'true',commercialRightsVerified:rights},httpMetadata:{contentType:'audio/mpeg'}};
 const env={KINDELORA_WELLBEING_RELEASE_APPROVED:'true',MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'x'.repeat(32),
 DB:{prepare(sql){return {bind(){return {async first(){return sql.includes('member_sessions')?(verified?{id:'test-member'}:null):{entitled};}}}}}},
 WELLBEING_PRIVATE:{async head(key){reads.push(key);return meta;},async get(key,options){reads.push(key);if(key==='approved/catalogue.json')return {json:async()=>({approved:true,sessions:malformed?[{id:'invalid',approved:true}]:published?[{id:'sleep-01',title:'Test story',duration:120,approved:true}]:[]})};if(key.endsWith('.json'))return {json:async()=>({id:'sleep-01',title:detailMismatch?'Changed title':'Test story',duration:120,approved:true,mode:'recorded',creator:'Test narrator',attribution:'Test fixture only',cues:[]})};const part=options?.range;return {...meta,range:part,body:part?bytes.slice(part.offset,part.offset+part.length):bytes};}}};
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

test('approved objects remain unreachable before catalogue publication, including range requests',async()=>{
 for(const [handler,range] of [[session,undefined],[audio,undefined],[audio,'bytes=1-3']]){
  const f=fixture({published:false,range});assert.equal((await handler(f)).status,404);assert.deepEqual(f.reads,['approved/catalogue.json']);
 }
});
test('malformed catalogue fails closed before content reads',async()=>{
 for(const handler of [audio,session]){const f=fixture({malformed:true});assert.equal((await handler(f)).status,503);assert.deepEqual(f.reads,['approved/catalogue.json']);}
});
test('session detail must match the published title',async()=>{assert.equal((await session(fixture({detailMismatch:true}))).status,503);});
test('catalogue rollback denies subsequent direct requests even with approved objects still stored',async()=>{
 const f=fixture();assert.equal((await audio(f)).status,200);
 const original=f.env.WELLBEING_PRIVATE.get;
 f.env.WELLBEING_PRIVATE.get=async function(key,options){if(key==='approved/catalogue.json')return {json:async()=>({approved:true,sessions:[]})};return original.call(this,key,options);};
 assert.equal((await audio(f)).status,404);assert.equal((await session(f)).status,404);
});
