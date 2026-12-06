import test from 'node:test';
import assert from 'node:assert/strict';
import {verify,firstExpansionPins} from './authenticated-release-probe.mjs';
const config={base:'https://staging.example.test',allowedOrigin:'https://staging.example.test',id:'sleep-01',plusCookie:'plus=test',freeCookie:'free=test'};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'cache-control':'private, no-store'}});
function mock(url,{headers}){
 if(headers.Cookie!==config.plusCookie)return json({entitled:false},headers.Cookie?403:401);
 if(url.pathname.endsWith('/access'))return json({available:true,entitled:true});
 if(url.pathname.endsWith('/catalogue'))return json({ok:true,sessions:[{id:config.id}]});
 if(url.pathname.endsWith('/session'))return json({ok:true,session:{id:config.id}});
 return new Response(new Uint8Array(1024),{status:206,headers:{'cache-control':'private, no-store','content-type':'audio/mpeg','content-range':'bytes 0-1023/2048'}});
}
test('verifies delivery without claiming browser playback',async()=>{const result=await verify(config,mock);assert.equal(result.plusAudioRangeVerified,true);assert.equal(result.installedPwaVerified,false);});
test('rejects wrong origin before network access',async()=>{await assert.rejects(verify({...config,allowedOrigin:'https://other.example.test'},()=>assert.fail('network accessed')),/configuration/);});
test('rejects disabled release as insufficient evidence',async()=>{await assert.rejects(verify(config,()=>json({available:false},503)),/Denial/);});
test('rejects anonymous success',async()=>{await assert.rejects(verify(config,()=>json({ok:true})),/Denial/);});
test('rejects invalid audio range',async()=>{await assert.rejects(verify(config,(url,options)=>options.headers.Range?json({ok:true}):mock(url,options)),/Audio range/);});

test('requires full digest as well as range for exact master proof',async()=>{
 const bytes=new Uint8Array(2048);
 const {createHash}=await import('node:crypto');
 const expectedSha256=createHash('sha256').update(bytes).digest('hex');
 const exactMock=(url,options)=>url.pathname.endsWith('/audio')&&!options.headers.Range&&options.headers.Cookie===config.plusCookie?new Response(bytes,{headers:{'cache-control':'private, no-store','content-type':'audio/mpeg'}}):mock(url,options);
 assert.equal((await verify({...config,expectedSha256},exactMock)).exactMasterVerified,true);
 await assert.rejects(verify({...config,expectedSha256:'0'.repeat(64)},exactMock),/Exact master mismatch/);
});

test('large audio requires exact pre-pinned length and digest',async()=>{
 const bytes=new Uint8Array(8_000_001);
 const {createHash}=await import('node:crypto');
 const expectedSha256=createHash('sha256').update(bytes).digest('hex');
 const exactMock=(url,options)=>{
  if(url.pathname.endsWith('/audio')&&options.headers.Cookie===config.plusCookie){
   if(options.headers.Range)return new Response(bytes.subarray(0,1024),{status:206,headers:{'cache-control':'private, no-store','content-type':'audio/mpeg','content-range':'bytes 0-1023/'+bytes.length}});
   return new Response(bytes,{headers:{'cache-control':'private, no-store','content-type':'audio/mpeg','content-length':String(bytes.length)}});
  }
  return mock(url,options);
 };
 await assert.rejects(verify({...config,expectedSha256},exactMock),/Unexpected master size/);
 await assert.rejects(verify({...config,expectedSha256,expectedBytes:bytes.length+1},exactMock),/Unexpected master size/);
 assert.equal((await verify({...config,expectedSha256,expectedBytes:bytes.length},exactMock)).exactMasterVerified,true);
});
test('rejects invalid large-file configuration before network access',async()=>{
 for(const expectedBytes of [0,-1,64*1024*1024+1,1.5])await assert.rejects(verify({...config,expectedSha256:'a'.repeat(64),expectedBytes},()=>assert.fail('network accessed')),/Invalid exact master length/);
});
test('first expansion pins contain original six plus three exact NPS masters',async()=>{
 const pins=await firstExpansionPins();
 assert.equal(pins.length,9);
 assert.equal(new Set(pins.map(p=>p.id)).size,9);
 assert.deepEqual(pins.slice(6).map(p=>p.id),['soundscapes-02','soundscapes-03','soundscapes-04']);
 assert.deepEqual(pins.slice(6).map(p=>p.expectedBytes),[11161056,21713808,36799440]);
});
test('published catalogue and session metadata must match reviewed master',async()=>{
 await assert.rejects(verify({...config,expectedTitle:'Exact title'},mock),/Published catalogue metadata mismatch/);
});

test('second expansion preserves the previous nine exact master pins and appends Moraine only',async()=>{
 const {secondExpansionPins,firstExpansionPins}=await import('./authenticated-release-probe.mjs');
 const pins=await secondExpansionPins();
 assert.equal(pins.length,10);
 assert.deepEqual(pins.slice(0,9),await firstExpansionPins());
 assert.equal(pins[9].id,'soundscapes-05');
 assert.equal(pins[9].expectedBytes,6857952);
 assert.equal(pins[9].sha256,'8fd2ad1bbffd4656af6d3083016b0d7122046a1577e596179d01ba5407f62bb9');
});

test('third expansion preserves ten prior pins and appends exactly two source-reviewed nature masters',async()=>{
 const {thirdExpansionPins,secondExpansionPins}=await import('./authenticated-release-probe.mjs');
 const pins=await thirdExpansionPins();
 assert.equal(pins.length,12);
 assert.deepEqual(pins.slice(0,10),await secondExpansionPins());
 assert.deepEqual(pins.slice(10).map(p=>p.id),['soundscapes-06','soundscapes-07']);
 assert.deepEqual(pins.slice(10).map(p=>p.expectedBytes),[9682592,8602680]);
});

test('fourth expansion preserves every prior pin and adds only quiet wetland dawn',async()=>{
 const {thirdExpansionPins,fourthExpansionPins}=await import('./authenticated-release-probe.mjs');
 const pins=await fourthExpansionPins();
 assert.equal(pins.length,13);
 assert.deepEqual(pins.slice(0,12),await thirdExpansionPins());
 assert.equal(pins[12].id,'soundscapes-08');
 assert.equal(pins[12].expectedBytes,15249056);
 assert.equal(pins[12].sha256,'a11fce483695007dc6c97e69b07b988a46d2a6b2e8a1557eb91520b72e6fe53a');
});
