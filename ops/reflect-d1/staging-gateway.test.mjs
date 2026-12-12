import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createStagingSourceGateway,createStagingVaultGateway} from './staging-gateway.mjs';
import {sessionSchema} from './vault-session.mjs';
import {proof} from './handoff.mjs';
const sourceOrigin='https://member.example.invalid',vaultOrigin='https://vault.example.invalid',subject='fictional-member',sourceRef='a'.repeat(64),verifier='b'.repeat(64);
function fixture(t){
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());sql.exec(sessionSchema);sql.exec('CREATE TABLE reflect_vault(owner TEXT PRIMARY KEY NOT NULL)');
 const vaultDb={prepare:q=>({bind:(...args)=>({first:async()=>sql.prepare(q).get(...args)??null,run:async()=>({success:true,meta:{changes:Number(sql.prepare(q).run(...args).changes)}})})})};
 let active=true,entitled=true,authorityUp=true,issuanceUp=true,source,clock=1000,verified=true;const calls=[];
 const binding=(role,handler)=>({fetch:async r=>{assert.equal(r.headers.has('cookie'),false);assert.equal(r.headers.has('authorization'),false);calls.push(role);return handler(r);}});
 const vault=createStagingVaultGateway({sourceOrigin,vaultOrigin,vaultDb,authorityBinding:binding('authority',r=>{if(!authorityUp)throw Error('Unavailable');return source.privateHandler(r);}),now:()=>clock,enabled:true});
 source=createStagingSourceGateway({sourceOrigin,vaultOrigin,ready:()=>true,member:async()=>verified?{id:subject,email_verified_at:'2026-01-01'}:null,verifyMemberPlusAccess:async()=>({entitled,reason:entitled?'active':'not_entitled'}),sourceReference:async()=>sourceRef,verifySourceSession:async x=>active&&x.subject===subject&&x.sourceRef===sourceRef?{...x,active:true,expires:1000000}:null,readEntitlement:async x=>({entitled:entitled&&x===subject}),issuanceBinding:binding('issuance',r=>{if(!issuanceUp)throw Error('Unavailable');return vault.privateHandler(r);}),enabled:true});
 const request=(origin,path,body={},headers={})=>new Request(origin+path,{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)});
 const issue=async()=>source.publicHandler(request(sourceOrigin,'/api/member/reflect-handoff',{challenge:await proof(verifier)},{cookie:'fictional=source-cookie'}),{});
 const redeem=code=>vault.publicHandler(request(vaultOrigin,'/api/reflect/redeem',{code,verifier}));
 const login=async()=>{const r=await issue();assert.equal(r.status,200);const code=(await r.json()).code;const a=await redeem(code);assert.equal(a.status,200);assert.deepEqual(await a.json(),{authenticated:true});return {code,cookie:a.headers.get('set-cookie').split(';')[0]};};
 const auth=cookie=>vault.authenticate(request(vaultOrigin,'/api/journal',{}, {cookie}));
 return {sql,source,vault,calls,request,issue,redeem,login,auth,disable:()=>active=false,free:()=>entitled=false,authorityDown:()=>authorityUp=false,issuanceDown:()=>issuanceUp=false,unverify:()=>verified=false,advance:n=>clock+=n};
}
test('two-way private binding exchange and authenticated journal principal',async t=>{const f=fixture(t),s=await f.login();assert.equal((await f.auth(s.cookie)).id,subject);assert.deepEqual(f.calls,['issuance','authority','authority','authority']);assert.equal((await f.vault.verifyEntitlement(subject)).entitled,true);assert.equal((await f.redeem(s.code)).status,503);});
test('existing cancelled owner retains authentication, new entitlement denied; nonowner denied',async t=>{const f=fixture(t);f.free();assert.equal((await f.issue()).status,403);f.sql.prepare('INSERT INTO reflect_vault VALUES(?)').run(subject);const s=await f.login();assert.equal((await f.auth(s.cookie)).id,subject);assert.equal((await f.vault.verifyEntitlement(subject)).entitled,false);});
test('private issuance outage does not create access codes',async t=>{const f=fixture(t);f.issuanceDown();assert.equal((await f.issue()).status,503);assert.equal(f.sql.prepare('SELECT count(*) n FROM reflect_handoff_v2').get().n,0);});
test('private authority outage revokes effective access and prevents new issuance',async t=>{const f=fixture(t),s=await f.login();f.authorityDown();assert.equal(await f.auth(s.cookie),null);assert.equal((await f.vault.verifyEntitlement(subject)).entitled,false);assert.equal((await f.issue()).status,503);});
test('source revocation and local logout each prevent later authentication',async t=>{const f=fixture(t),s=await f.login();const logout=await f.vault.publicHandler(f.request(vaultOrigin,'/api/reflect/logout',{}, {cookie:s.cookie}));assert.equal(logout.status,200);assert.equal(await f.auth(s.cookie),null);const fresh=await f.login();f.disable();assert.equal(await f.auth(fresh.cookie),null);assert.equal((await f.issue()).status,503);});
test('public interfaces do not dispatch private RPC routes',async t=>{const f=fixture(t);for(const host of [sourceOrigin,vaultOrigin,'https://reflect-authority.invalid','https://reflect-issuance.invalid']){assert.equal((await f.source.publicHandler(f.request(host,'/rpc',{operation:'entitlement',subject}),{})).status,404);assert.equal((await f.vault.publicHandler(f.request(host,'/rpc',{operation:'exists',subject}))).status,404);}assert.equal(f.calls.length,0);});
test('disabled, missing or overlapping gateway configuration rejects construction',()=>{for(const make of [createStagingSourceGateway,createStagingVaultGateway]){assert.throws(()=>make());assert.throws(()=>make({sourceOrigin,vaultOrigin:sourceOrigin,enabled:true}));assert.throws(()=>make({sourceOrigin,vaultOrigin,enabled:true}));}});
