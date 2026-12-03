import test from 'node:test';
import assert from 'node:assert/strict';
import {approvedSession,onRequestGet} from '../functions/api/wellbeing/catalogue.js';
const entry={id:'breathe-01',title:'Calm',duration:120};
const valid={...entry,approved:true,cues:[[0,'Welcome'],[30,'Rest']]};
test('only matching approved payload with valid cues is listed',()=>{
 assert.equal(approvedSession(valid,entry),true);
 for(const change of [{approved:false},{id:'sleep-01'},{title:'Other'},{duration:121},{cues:[]},{cues:[[120,'Late']]},{cues:[[20,'A'],[10,'B']]},{cues:[[0,' ']]}])assert.equal(approvedSession({...valid,...change},entry),false);
});
test('disabled release never accesses private catalogue storage',async()=>{
 const response=await onRequestGet({request:new Request('https://example.test/api/wellbeing/catalogue'),env:{WELLBEING_PRIVATE:{get(){throw new Error('unexpected read')}}}});
 assert.equal(response.status,503);
 assert.equal((await response.json()).entitled,false);
});

function fixture({entitled=1,verified=true,rights='true',approved='true',size=128,duplicate=false}={}){
 const reads=[];
 const env={KINDELORA_WELLBEING_RELEASE_APPROVED:'true',MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'x'.repeat(32),
 DB:{prepare(sql){return {bind(...args){return {async first(){
 if(sql.includes('member_sessions')){assert.match(args[0],/^[a-f0-9]{64}$/);return verified?{id:'member-test'}:null;}
 assert.match(sql,/plus_subscriptions/);assert.equal(args[0],'member-test');return {entitled};
 }}}}}},
 WELLBEING_PRIVATE:{async get(key){reads.push(key);return {async json(){return key==='approved/catalogue.json'?{approved:true,sessions:duplicate?[{...entry,approved:true},{...entry,approved:true}]:[{...entry,approved:true}]}:valid;}};},
 async head(key){reads.push(key);return {size,customMetadata:{approved,commercialRightsVerified:rights},httpMetadata:{contentType:'audio/mpeg'}};}}};
 const request=new Request('https://example.test/api/wellbeing/catalogue',{headers:{cookie:'kindelora_session='+'a'.repeat(64)}});
 return {env,request,reads};
}
test('verified entitled member receives only safe catalogue metadata',async()=>{
 const f=fixture();const response=await onRequestGet(f);
 assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true,sessions:[entry]});
 assert.match(response.headers.get('cache-control'),/private.*no-store/);assert.equal(response.headers.get('vary'),'Cookie');
 assert.equal(f.reads.length,3);
});
test('verified free member and invalid session never read private storage',async()=>{
 for(const [options,status] of [[{entitled:0},403],[{verified:false},401]]){
 const f=fixture(options);assert.equal((await onRequestGet(f)).status,status);assert.deepEqual(f.reads,[]);
 }
});
test('missing rights, approval or audio bytes exclude the session',async()=>{
 for(const options of [{rights:'false'},{approved:'false'},{size:0},{size:-1},{size:1.5},{size:'128'}]){
 const response=await onRequestGet(fixture(options));assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true,sessions:[]});
 }
});
test('duplicate catalogue entries fail closed',async()=>{
 const response=await onRequestGet(fixture({duplicate:true}));assert.equal(response.status,503);
});

test('session validation rejects blank or oversized titles and excessive duration',()=>{for(const change of [{title:' '},{title:'x'.repeat(121)},{duration:3601}]){const candidate={...valid,...change};assert.equal(approvedSession(candidate,candidate),false);}});

test('only soundscapes may omit narration',()=>{const s={id:'soundscapes-01',title:'Rain',duration:300};assert.equal(approvedSession({...s,approved:true,cues:[]},s),true);assert.equal(approvedSession({...valid,cues:[]},entry),false);});

test('category filter preserves authorization and avoids unrelated object reads',async()=>{const f=fixture();f.request=new Request(f.request.url+'?category=sleep',{headers:f.request.headers});const response=await onRequestGet(f);assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true,sessions:[]});assert.deepEqual(f.reads,['approved/catalogue.json']);});
test('invalid category fails closed',async()=>{const f=fixture();f.request=new Request(f.request.url+'?category=unknown',{headers:f.request.headers});assert.equal((await onRequestGet(f)).status,400);});
