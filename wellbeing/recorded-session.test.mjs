import test from 'node:test';
import assert from 'node:assert/strict';
import {validRecordedSession} from './recorded-session.mjs';
import {loadPrivateSession} from './private-session-client.mjs';
test('recorded sessions require creator and attribution without fabricated cues',async()=>{
 const s={id:'sleep-01',title:'Story',duration:300,mode:'recorded',creator:'Original narrator',attribution:'Original source and license',cues:[]};
 assert.equal(validRecordedSession(s),true);
 assert.equal(validRecordedSession({...s,creator:''}),false);
 assert.equal(validRecordedSession({...s,cues:[[0,'invented']]}),false);
 const fetcher=async url=>({ok:true,json:async()=>url.endsWith('/access')?{entitled:true,available:true}:{ok:true,session:s}});
 assert.equal((await loadPrivateSession(s.id,{fetcher})).session.creator,s.creator);
});
