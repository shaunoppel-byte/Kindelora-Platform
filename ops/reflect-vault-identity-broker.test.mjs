import test from "node:test";
import assert from "node:assert/strict";
import {createVaultIdentityBroker,createIdentityCrypto} from "./reflect-vault-identity-broker.mjs";
import {webcrypto} from "node:crypto";
async function runCases(make){
 const assert=x=>{if(!x)throw Error("identity contract assertion")};const rejects=async f=>{let ok=false;try{await f()}catch{ok=true}assert(ok)};let n=0;const test=async f=>{await f();n++};
 const issuer="https://member.example.invalid",audience="https://vault.example.invalid",proof="v".repeat(43),tx="f".repeat(64),otherTx="e".repeat(64);
 function fixture(){
  let t=1000,serial=0,unavailable=false,failSession=false,refreshHook=null,readHook=null;const handoffs=new Map(),sessions=new Map();
  const auth={authenticated:true,subject:"fictional-member",vaultId:"opaque-vault",mainSessionId:"main-session",entitled:true,expiresAt:2000000};
  const digest=async(p,k)=>(p==="session"?"b":"a")+k.slice(1);
  const challengeFor=async v=>v===proof?"C".repeat(43):"D".repeat(43);
  const store={putHandoff:async r=>{if(handoffs.has(r.digest))return false;handoffs.set(r.digest,r);return true},consumeHandoff:async q=>{const r=handoffs.get(q.digest);if(!r||r.expiresAt<=q.now||["issuer","audience","challenge","transactionId"].some(k=>r[k]!==q[k]))return null;handoffs.delete(q.digest);return r},putSession:async r=>{if(failSession||sessions.has(r.tokenHash))return false;sessions.set(r.tokenHash,r);return true},getSession:async h=>{readHook?.();return sessions.get(h)},revokeSession:async h=>{sessions.delete(h)}};
  const broker=make({store,authenticateMain:async context=>context==="trusted-context"?auth:null,refreshIdentity:async()=>{if(unavailable)throw Error("fixture unavailable");refreshHook?.();return auth},randomToken:()=>String(++serial).padStart(64,"0"),digestToken:digest,challengeFor,clock:()=>t,issuer,audience});
  const issue=(o={})=>broker.issue({mainContext:"trusted-context",challenge:"C".repeat(43),transactionId:tx,audience,...o});
  const redeem=(code,o={})=>broker.redeem({code,verifier:proof,transactionId:tx,audience,...o});
  const authority=(token,o={})=>broker.authority({token,audience,...o});
  const login=async()=>redeem((await issue()).code);
  return {broker,auth,handoffs,sessions,issue,redeem,authority,login,advance:n=>t+=n,unavailable:()=>unavailable=true,failSession:()=>failSession=true,refreshHook:f=>refreshHook=f,readHook:f=>readHook=f};
 }
 await test(async()=>{const x=fixture();const p=await x.issue();assert(p.expiresAt===61000&&x.handoffs.size===1&&!JSON.stringify([...x.handoffs.values()]).includes(p.code));const s=await x.redeem(p.code);assert(s.expiresAt===901000&&x.handoffs.size===0&&x.sessions.size===1&&!JSON.stringify([...x.sessions.values()]).includes(s.token));const a=await x.authority(s.token);assert(a.subject===x.auth.subject&&a.vaultId===x.auth.vaultId&&a.entitled&&!Object.hasOwn(a,"token"))});
 await test(async()=>{const x=fixture();await rejects(()=>x.issue({mainContext:"browser-id"}));assert(x.handoffs.size===0)});
 await test(async()=>{const x=fixture();x.auth.subject="wellbeing-prod-qa-fictional";await rejects(()=>x.issue());assert(x.handoffs.size===0)});
 await test(async()=>{const x=fixture();x.auth.qa=true;await rejects(()=>x.issue())});
 await test(async()=>{const x=fixture();await rejects(()=>x.issue({audience:issuer}));await rejects(()=>x.issue({challenge:"plain"}));await rejects(()=>x.issue({transactionId:"unknown"}));assert(x.handoffs.size===0)});
 await test(async()=>{const x=fixture(),p=await x.issue();await rejects(()=>x.redeem(p.code,{verifier:"w".repeat(43)}));await rejects(()=>x.redeem(p.code,{transactionId:otherTx}));await rejects(()=>x.redeem(p.code,{audience:issuer}));assert(x.handoffs.size===1);await x.redeem(p.code);await rejects(()=>x.redeem(p.code))});
 await test(async()=>{const x=fixture(),p=await x.issue();x.advance(60000);await rejects(()=>x.redeem(p.code));assert(x.sessions.size===0)});
 await test(async()=>{const x=fixture(),p=await x.issue();const results=await Promise.allSettled([x.redeem(p.code),x.redeem(p.code)]);assert(results.filter(r=>r.status==="fulfilled").length===1&&x.sessions.size===1)});
 await test(async()=>{const x=fixture(),p=await x.issue();x.auth.authenticated=false;await rejects(()=>x.redeem(p.code));assert(x.sessions.size===0&&x.handoffs.size===0)});
 await test(async()=>{const x=fixture(),p=await x.issue();x.auth.vaultId="other";await rejects(()=>x.redeem(p.code));assert(x.sessions.size===0)});
 await test(async()=>{const x=fixture(),p=await x.issue();x.auth.mainSessionId="switched";await rejects(()=>x.redeem(p.code));assert(x.sessions.size===0)});
 await test(async()=>{const x=fixture(),p=await x.issue();x.failSession();await rejects(()=>x.redeem(p.code));assert(x.handoffs.size===0&&x.sessions.size===0);await rejects(()=>x.redeem(p.code))});
 await test(async()=>{const x=fixture(),s=await x.login();x.auth.entitled=false;assert((await x.authority(s.token)).entitled===false);x.auth.entitled=true;assert((await x.authority(s.token)).entitled===true)});
 await test(async()=>{const x=fixture();x.auth.entitled=false;const s=await x.login();assert((await x.authority(s.token)).entitled===false)});
 await test(async()=>{const x=fixture(),s=await x.login();await rejects(()=>x.authority(s.token,{audience:issuer}));await rejects(()=>x.authority("0".repeat(64)));x.advance(900000);await rejects(()=>x.authority(s.token))});
 await test(async()=>{const x=fixture(),s=await x.login();x.auth.authenticated=false;await rejects(()=>x.authority(s.token))});
 await test(async()=>{const x=fixture(),s=await x.login();x.unavailable();await rejects(()=>x.authority(s.token))});
 await test(async()=>{const x=fixture(),s=await x.login();await x.broker.revoke({token:s.token,audience});await rejects(()=>x.authority(s.token));assert(x.sessions.size===0)});
 await test(async()=>{const x=fixture(),s=await x.login();x.refreshHook(()=>x.sessions.clear());await rejects(()=>x.authority(s.token))});
 await test(async()=>{const x=fixture();x.auth.expiresAt=2500;const p=await x.issue();assert(p.expiresAt===2500);const s=await x.redeem(p.code);assert(s.expiresAt===2500);x.advance(1500);await rejects(()=>x.authority(s.token))});
 await test(async()=>{const x=fixture(),s=await x.login();x.auth.expiresAt=2500;let reads=0;x.readHook(()=>{if(++reads===2)x.advance(1500)});await rejects(()=>x.authority(s.token))});
 return n;
}
test("21 synthetic broker contract cases",async()=>assert.equal(await runCases(createVaultIdentityBroker),21));
test("RFC 7636 S256 example and domain-separated token digests",async()=>{const c=createIdentityCrypto(webcrypto);assert.equal(await c.challengeFor("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),"E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");const token=c.randomToken();assert.match(token,/^[a-f0-9]{64}$/);assert.notEqual(token,c.randomToken());assert.notEqual(await c.digestToken("handoff",token),await c.digestToken("session",token));assert.match(await c.digestToken("session",token),/^[a-f0-9]{64}$/);await assert.rejects(c.challengeFor("short"));await assert.rejects(c.digestToken("other",token))});
