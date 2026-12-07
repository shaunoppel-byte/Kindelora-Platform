import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import {onRequestGet,onRequestHead} from "../functions/api/member/monday/[id].js";
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const pepper="monday-test-pepper-".repeat(3),token="a".repeat(64);
const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token+pepper))),b=>b.toString(16).padStart(2,"0")).join("");
let paid=true,stored=true,changed=false,audioHeads=0,audioGets=0;
const env={MEMBER_AUTH_ENABLED:"true",MEMBER_AUTH_PEPPER:pepper,DB:{prepare(sql){return{bind(...args){return{async first(){if(sql.includes("FROM member_sessions"))return args[0]===hash?{id:"member-verified-001",email_normalized:"member@test.example"}:null;if(sql.includes("FROM plus_subscriptions")){assert.equal(args[0],"member-verified-001");return {entitled:paid?1:0}};throw Error("unexpected query")}}}}}},PRIVATE_MONDAY_MEDIA:{
 async head(key){audioHeads++;return stored&&key==="editions/mm-2026-11-16.mp3"?{size:3,etag:"test-audio-etag"}:null;},
 async get(key,options){
  if(!stored)return null;
  if(key==="editions/mm-2026-11-16.json")return {body:'{"title":"protected"}'};
  if(key!=="editions/mm-2026-11-16.mp3")return null;
  audioGets++;
  assert.equal(options?.onlyIf?.etagMatches,"test-audio-etag");
  const bytes=new Uint8Array([73,68,51]),part=options.range;
  return {size:bytes.length,etag:changed?"replacement-etag":"test-audio-etag",range:part,body:part?bytes.slice(part.offset,part.offset+part.length):bytes};
 }
}};
const request=(auth,format="text")=>new Request("https://kindelora.pages.dev/api/member/monday/mm-2026-11-16?format="+format,{headers:auth?{cookie:"kindelora_session="+token}:{}});
const call=(auth,format="text",e=env,id="mm-2026-11-16")=>onRequestGet({request:request(auth,format),env:e,params:{id}});
assert.equal((await call(false)).status,401);
assert.equal((await call(true)).status,200);
let response=await call(true,"audio");assert.equal(response.status,200);assert.equal(response.headers.get("content-type"),"audio/mpeg");assert.equal(response.headers.get("cache-control"),"private, no-store");
paid=false;assert.equal((await call(true)).status,403);assert.equal((await call(true,"audio")).status,403);
paid=true;assert.equal((await call(true,"text",{...env,PRIVATE_MONDAY_MEDIA:null})).status,503);
assert.equal((await call(true,"text",{...env,MEMBER_AUTH_ENABLED:"false"})).status,503);
assert.equal((await call(true,"text",env,"../../private")).status,404);
stored=false;assert.equal((await call(true)).status,404);
console.log("PASS: private Monday content and MP3 require server-verified PLUS, deny guest/free, missing storage, bad id and missing object");

const head=(auth,e=env,id="mm-2026-11-16")=>onRequestHead({request:new Request("https://kindelora.pages.dev/api/member/monday/"+id+"?format=audio",{method:"HEAD",headers:auth?{cookie:"kindelora_session="+token}:{}}),env:e,params:{id}});
stored=true;paid=true;
assert.equal((await head(false)).status,401);
const available=await head(true);assert.equal(available.status,200);assert.equal(available.headers.get("content-type"),"audio/mpeg");assert.equal(available.headers.get("cache-control"),"private, no-store");assert.equal(await available.text(),"");
paid=false;assert.equal((await head(true)).status,403);
paid=true;assert.equal((await head(true,{...env,PRIVATE_MONDAY_MEDIA:null})).status,503);assert.equal((await head(true,env,"../../private")).status,404);
stored=false;assert.equal((await head(true)).status,404);
console.log("PASS: audio availability HEAD checks preserve server entitlement and never send media bytes");

stored=true;paid=true;
const ranged=(auth,range)=>onRequestGet({request:new Request("https://kindelora.pages.dev/api/member/monday/mm-2026-11-16?format=audio",{headers:{...(auth?{cookie:"kindelora_session="+token}:{}),Range:range}}),env,params:{id:"mm-2026-11-16"}});
const before=[audioHeads,audioGets];
assert.equal((await ranged(false,"bytes=0-1")).status,401);
paid=false;assert.equal((await ranged(true,"bytes=0-1")).status,403);
assert.deepEqual([audioHeads,audioGets],before,"unentitled requests must not touch audio storage");
paid=true;
const reads=audioGets;
const meta=await head(true);assert.equal(meta.headers.get("content-length"),"3");assert.equal(meta.headers.get("accept-ranges"),"bytes");assert.equal(audioGets,reads);
const part=await ranged(true,"bytes=1-2");assert.equal(part.status,206);assert.equal(part.headers.get("content-range"),"bytes 1-2/3");assert.equal(part.headers.get("content-length"),"2");assert.equal(part.headers.get("cache-control"),"private, no-store");assert.deepEqual([...new Uint8Array(await part.arrayBuffer())],[68,51]);
const invalid=await ranged(true,"bytes=3-");assert.equal(invalid.status,416);assert.equal(invalid.headers.get("content-range"),"bytes */3");assert.equal(audioGets,reads+1);
changed=true;assert.equal((await ranged(true,"bytes=0-1")).status,503);changed=false;
stored=false;assert.equal((await ranged(true,"bytes=0-1")).status,404);
console.log("PASS: actual gated Monday route denies unentitled range requests without storage access; HEAD, 206, 416, conditional ETag mismatch and missing audio verified");
