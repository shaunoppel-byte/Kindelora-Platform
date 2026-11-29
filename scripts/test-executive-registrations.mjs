import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../functions/api/member/executive-registrations.js',import.meta.url),'utf8').replace(/^import .*;$/m,'').replace(/export /g,'');
let reads=0;
const context=vm.createContext({reply:(body,status=200)=>({body,status}),ready:e=>e.enabled,member:async(r,e)=>e.user,Date,Number});
vm.runInContext(source+'\nglobalThis.handler=onRequestGet;globalThis.reject=onRequest;',context);
const run=(overrides={},count=0)=>context.handler({request:{},env:{enabled:true,FINANCE_OWNER_MEMBER_ID:'owner',user:{id:'owner'},DB:{prepare(sql){reads++;assert.match(sql,/email_verified_at IS NOT NULL AND disabled_at IS NULL/);return {bind(from,to){assert.ok(from<=to);return {first:async()=>({verified_count:count})}}}}},...overrides}});
assert.equal((await run({enabled:false})).status,503);
assert.equal((await run({FINANCE_OWNER_MEMBER_ID:''})).status,503);
assert.equal((await run({user:null})).status,401);
assert.equal((await run({user:{id:'other'}})).status,403);
assert.equal(reads,0);
for(const count of [0,42]){const r=await run({},count);assert.equal(r.status,200);assert.equal(r.body.verifiedCount,count);assert.equal(r.body.source,'verified_member_registrations');assert.ok(r.body.asOf);}
for(const count of [-1,1.5,'0',null])assert.equal((await run({},count)).status,503);
assert.equal((await run({DB:{prepare(){throw Error('offline')}}})).status,503);
assert.equal(context.reject().status,405);
console.log('Registration aggregate authorization and integrity tests passed');
