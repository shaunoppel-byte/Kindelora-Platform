import test from 'node:test';
import assert from 'node:assert/strict';
import {loadPrivateSession} from './private-session-client.mjs';
const json=(v,status=200)=>new Response(JSON.stringify(v),{status});
test('denied gate never fetches session',async()=>{let calls=0;await assert.rejects(loadPrivateSession('sleep-01',{fetcher:async()=>{calls++;return json({},403)}}));assert.equal(calls,1)});
test('valid private session uses no-store same-origin requests',async()=>{const calls=[];const result=await loadPrivateSession('sleep-01',{fetcher:async(url,options)=>{calls.push(url);assert.equal(options.cache,'no-store');assert.equal(options.credentials,'same-origin');return calls.length===1?json({entitled:true,available:true}):json({ok:true,session:{id:'sleep-01',title:'Rest',duration:60,cues:[[0,'Rest gently']]}})}});assert.equal(calls.length,2);assert.equal(result.audioUrl,'/api/wellbeing/audio?id=sleep-01')});
test('invalid IDs never fetch',async()=>{await assert.rejects(loadPrivateSession('../x',{fetcher:()=>assert.fail()}))});
test('invalid cue rejected',async()=>{let n=0;await assert.rejects(loadPrivateSession('sleep-01',{fetcher:async()=>++n===1?json({entitled:true,available:true}):json({ok:true,session:{id:'sleep-01',title:'Rest',duration:60,cues:[[61,'Invalid']]}})}))});
