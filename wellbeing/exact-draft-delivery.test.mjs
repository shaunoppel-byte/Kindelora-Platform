// Ephemeral test fixtures only. Never changes R2 metadata or releases a recording.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {onRequestGet as audio} from '../functions/api/wellbeing/audio.js';
const digests={
 'breathe-01':'f6aa475ecf7dd18c996110a41bda965b52c8e93f3c2a7f2eae8f0e3dee30a9f6',
 'reset-01':'9778bb43503ebe0760bc195a017e340b41244753712ae61d521c7e99c6184620',
 'sleep-01':'0967a5d161196332d422da7ade180204c7297e4aed59c7e0b204e781b620919e'
};
const hash=b=>createHash('sha256').update(b).digest('hex');
const root=process.env.WELLBEING_EXACT_DRAFT_ROOT;
function fixture(id,bytes,{identity='plus',release=true,approved=true,rights=true,range}={}){
 const reads=[];
 const meta={size:bytes.length,etag:hash(bytes),customMetadata:{approved:String(approved),commercialRightsVerified:String(rights)},httpMetadata:{contentType:'audio/mpeg'}};
 const env={KINDELORA_WELLBEING_RELEASE_APPROVED:String(release),MEMBER_AUTH_ENABLED:'true',MEMBER_AUTH_PEPPER:'x'.repeat(32),
 DB:{prepare(sql){return {bind(){return {async first(){return sql.includes('member_sessions')?{id:'ephemeral-fixture'}:{entitled:identity==='plus'?1:0};}}}}}},
 WELLBEING_PRIVATE:{async head(key){assert.equal(key,'approved/audio/'+id+'.mp3');reads.push(key);return meta;},
 async get(key,options){if(key==='approved/catalogue.json'){reads.push(key);return {json:async()=>({approved:true,sessions:[{id,title:'Exact draft fixture',duration:120,approved:true}]})};}assert.equal(key,'approved/audio/'+id+'.mp3');reads.push(key);const part=options?.range;if(part)assert.equal(options.onlyIf.etagMatches,meta.etag);return {...meta,range:part,body:part?bytes.slice(part.offset,part.offset+part.length):bytes};}}};
 const headers={};if(identity!=='anonymous')headers.Cookie='kindelora_session='+'a'.repeat(64);if(range)headers.Range=range;
 return {env,reads,request:new Request('https://fixture.invalid/api/wellbeing/audio?id='+id,{headers})};
}
for(const [id,digest] of Object.entries(digests)){
 test(id+' exact uploaded bytes, local delivery and range contract',{skip:!root},async()=>{
  assert.ok(root,'Missing exact draft root');
  const bytes=new Uint8Array(await readFile(join(root,id+'.mp3')));
  assert.equal(hash(bytes),digest);
  assert.ok(bytes.length>4096);
  for(const [opts,status,noReads] of [[{identity:'anonymous'},401,true],[{identity:'free'},403,true],[{release:false},503,true],[{approved:false},503,false],[{rights:false},503,false]]){
   const f=fixture(id,bytes,opts);assert.equal((await audio(f)).status,status);
   if(noReads)assert.deepEqual(f.reads,[]);
  }
  const full=await audio(fixture(id,bytes));
  assert.equal(full.status,200);assert.equal(hash(Buffer.from(await full.arrayBuffer())),digest);
  assert.equal(full.headers.get('content-type'),'audio/mpeg');assert.match(full.headers.get('cache-control'),/private, no-store/);
  const start=Math.floor(bytes.length/2),end=start+1023;
  const part=await audio(fixture(id,bytes,{range:'bytes='+start+'-'+end}));
  assert.equal(part.status,206);assert.equal(part.headers.get('content-range'),'bytes '+start+'-'+end+'/'+bytes.length);
  assert.deepEqual(new Uint8Array(await part.arrayBuffer()),bytes.slice(start,end+1));
  assert.equal((await audio(fixture(id,bytes,{range:'bytes='+bytes.length+'-'}))).status,416);
 });
}
