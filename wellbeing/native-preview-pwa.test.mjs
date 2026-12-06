import test from 'node:test';
import assert from 'node:assert/strict';
import {installNativePwa,launchNativePwa,nativeCommand} from './native-preview-pwa.mjs';
const id='https://qa.kindelora.pages.dev/';
test('native install verifies exact OS state before setting standalone and launching',async()=>{
 const calls=[];const cdp={async send(method,params){calls.push([method,params]);return method==='PWA.getOsAppState'?{badgeCount:0,fileHandlers:[]}:method==='PWA.launch'?{targetId:'actual-browser-target'}:{}}};
 await installNativePwa(cdp,id);
 assert.equal(await launchNativePwa(cdp,id),'actual-browser-target');
 assert.deepEqual(calls,[
 ['PWA.install',{manifestId:id,installUrlOrBundleUrl:id}],
 ['PWA.getOsAppState',{manifestId:id}],
 ['PWA.changeAppUserSettings',{manifestId:id,displayMode:'standalone'}],
 ['PWA.launch',{manifestId:id}]
 ]);
});
test('failed installation cannot become success',async()=>{
 await assert.rejects(installNativePwa({send:async()=>{throw Error('install failed')}},id),/install failed/);
});
test('missing native OS state fails closed',async()=>{
 await assert.rejects(installNativePwa({send:async()=>({})},id),/Native OS app state/);
});
test('missing native launch target fails closed',async()=>{
 await assert.rejects(launchNativePwa({send:async()=>({})},id),/target unavailable/);
});
test('untrusted and production identities refused without commands',async()=>{
 for(const bad of ['https://kindelora.pages.dev/','https://qa.kindelora.pages.dev.example.org/','http://qa.kindelora.pages.dev/']){
  await assert.rejects(installNativePwa({send(){assert.fail('native command sent')}},bad),/Unexpected Preview/);
 }
});
test('native command has a bounded timeout',async()=>{
 await assert.rejects(nativeCommand({send:()=>new Promise(()=>{})},'PWA.install',{},5),/timeout/);
});
