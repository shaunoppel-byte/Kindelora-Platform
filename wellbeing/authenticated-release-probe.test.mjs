import test from 'node:test';
import assert from 'node:assert/strict';
import {verify} from './authenticated-release-probe.mjs';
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
