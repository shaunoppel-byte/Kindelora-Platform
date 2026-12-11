// Isolated contract candidate; not an OAuth server or deployed authentication boundary.
export function createVaultIdentityBroker({store,authenticateMain,refreshIdentity,randomToken,digestToken,challengeFor,clock,issuer,audience}={}){
 const fail=()=>{throw Error("vault identity unavailable")};
 const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 const opaque=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const challenge=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{43}$/.test(x);
 const verifier=x=>typeof x==="string"&&/^[A-Za-z0-9._~-]{43,128}$/.test(x);
 // Narrow reference configuration: lowercase DNS names, HTTPS, default port.
 const origin=x=>typeof x==="string"&&x.length<=255&&/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(x);
 if(!origin(issuer)||!origin(audience)||issuer===audience||![authenticateMain,refreshIdentity,randomToken,digestToken,challengeFor,clock].every(f=>typeof f==="function")||!store||!["putHandoff","consumeHandoff","putSession","getSession","revokeSession"].every(k=>typeof store[k]==="function"))fail();
 const now=()=>{const t=clock();if(!Number.isSafeInteger(t)||t<0||t>Number.MAX_SAFE_INTEGER-900000)fail();return t};
 const requireAudience=a=>{if(a!==audience)fail()};
 function identity(a,t){
  if(!a||a.authenticated!==true||a.qa===true||!id(a.subject)||a.subject.startsWith("wellbeing-prod-qa-")||!id(a.vaultId)||!id(a.mainSessionId)||typeof a.entitled!=="boolean"||!Number.isSafeInteger(a.expiresAt)||a.expiresAt<=t)fail();
  return Object.freeze({subject:a.subject,vaultId:a.vaultId,mainSessionId:a.mainSessionId,entitled:a.entitled,expiresAt:a.expiresAt});
 }
 const hash=async(purpose,token)=>{if(!opaque(token))fail();const d=await digestToken(purpose,token);if(!opaque(d))fail();return d};
 const mint=()=>{const t=randomToken();if(!opaque(t))fail();return t};
 const match=(a,b)=>a.subject===b.subject&&a.vaultId===b.vaultId&&a.mainSessionId===b.mainSessionId;
 const fresh=async r=>{const a=identity(await refreshIdentity({subject:r.subject,mainSessionId:r.mainSessionId}),now());if(!match(a,r))fail();return a};
 const scope=r=>r&&r.issuer===issuer&&r.audience===audience&&Number.isSafeInteger(r.expiresAt)&&r.expiresAt>now();
 const safe=fn=>async o=>{try{return await fn(o)}catch{fail()}};
 const issue=safe(async({mainContext,challenge:proof,transactionId,audience:target}={})=>{
  requireAudience(target);if(!challenge(proof)||!opaque(transactionId))fail();
  const a=identity(await authenticateMain(mainContext),now());
  const code=mint(),digest=await hash("handoff",code),t=now();
  const expiresAt=Math.min(a.expiresAt,t+60000);if(expiresAt<=t)fail();
  const record=Object.freeze({digest,issuer,audience,challenge:proof,transactionId,subject:a.subject,vaultId:a.vaultId,mainSessionId:a.mainSessionId,expiresAt});
  if(await store.putHandoff(record)!==true)fail();
  return Object.freeze({code,expiresAt});
 });
 const redeem=safe(async({code,verifier:proof,transactionId,audience:target}={})=>{
  requireAudience(target);if(!verifier(proof)||!opaque(transactionId))fail();
  const d=await hash("handoff",code),c=await challengeFor(proof);if(!challenge(c))fail();
  // Adapter must atomically match every supplied field, require unexpired, and consume once.
  const r=await store.consumeHandoff({digest:d,issuer,audience,challenge:c,transactionId,now:now()});
  if(!scope(r)||r.digest!==d||r.challenge!==c||r.transactionId!==transactionId)fail();
  const a=await fresh(r),token=mint(),tokenHash=await hash("session",token),sessionId=mint(),t=now();
  const expiresAt=Math.min(a.expiresAt,t+900000);if(expiresAt<=t)fail();
  const session=Object.freeze({tokenHash,sessionId,issuer,audience,subject:a.subject,vaultId:a.vaultId,mainSessionId:a.mainSessionId,expiresAt});
  if(await store.putSession(session)!==true)fail();
  try{const current=await fresh(session);if(current.expiresAt<=now()||!scope(session))fail()}catch{await store.revokeSession(tokenHash);fail()}
  return Object.freeze({token,expiresAt});
 });
 const authority=safe(async({token,audience:target}={})=>{
  requireAudience(target);const d=await hash("session",token),r=await store.getSession(d);
  if(!scope(r)||r.tokenHash!==d||!opaque(r.sessionId))fail();
  const a=await fresh(r),again=await store.getSession(d);
  if(a.expiresAt<=now()||!scope(again)||again.tokenHash!==d||again.sessionId!==r.sessionId||again.expiresAt!==r.expiresAt||!match(again,r))fail();
  return Object.freeze({authenticated:true,subject:a.subject,vaultId:a.vaultId,sessionId:r.sessionId,entitled:a.entitled});
 });
 const revoke=safe(async({token,audience:target}={})=>{requireAudience(target);const d=await hash("session",token);await store.revokeSession(d);return Object.freeze({revoked:true})});
 return Object.freeze({issue,redeem,authority,revoke});
}
export function createIdentityCrypto(crypto){
 if(!crypto||typeof crypto.getRandomValues!=="function"||typeof crypto.subtle?.digest!=="function")throw Error("identity crypto unavailable");
 const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");
 const sha=async s=>new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
 const base64url=b=>btoa(String.fromCharCode(...b)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
 return Object.freeze({randomToken:()=>hex(crypto.getRandomValues(new Uint8Array(32))),digestToken:async(purpose,token)=>{if(!["handoff","session"].includes(purpose)||! /^[a-f0-9]{64}$/.test(token))throw Error("invalid token");return hex(await sha("KINDELORA-REFLECT-IDENTITY-v1:"+purpose+":"+token))},challengeFor:async verifier=>{if(typeof verifier!=="string"||!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier))throw Error("invalid verifier");return base64url(await sha(verifier))}});
}
