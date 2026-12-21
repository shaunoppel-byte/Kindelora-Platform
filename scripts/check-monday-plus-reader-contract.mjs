#!/usr/bin/env node
// Static security contract for the shared website/installed-PWA Monday reader.
// This is not production entitlement, storage, audio-playback or release-GO evidence.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const page=read('motivational-monday.html');
const reader=read('monday-plus-reader.js');
const sw=read('sw.js');
const route=read('functions/api/member/monday/[id].js');
assert.match(page,/src="\/monday-plus-reader\.js"/);
assert.match(page,/id="message-text"/);
assert.match(page,/id="narration-audio" controls/);
const audioTag=page.match(/<audio\b[^>]*id="narration-audio"[^>]*>/)?.[0];
assert.ok(audioTag,'audio player missing');
assert.doesNotMatch(audioTag,/\bsrc\s*=/,'premium audio must not have a static source');
assert.match(reader,/credentials:'same-origin'/);
assert.match(reader,/cache:'no-store'/);
for(const code of [401,403,404])assert.match(reader,new RegExp('r\\.status==='+code));
assert.match(reader,/if\(!r\.ok\)/);
assert.match(reader,/audio\.src=endpoint\+'\?format=audio'/);
assert.match(reader,/textContent=value/,'render premium text as text, not injected HTML');
assert.match(route,/verifyPlusEntitlement/);
assert.match(route,/verifiedIdentitySubject:user\.id/);
assert.match(route,/PRIVATE_MONDAY_MEDIA/);
assert.match(route,/private, no-store/);
assert.match(sw,/url\.pathname\.startsWith\("\/api\/"\)/,'PWA must bypass API caching');
assert.ok(!JSON.parse(sw.match(/const ASSETS=(\[[^;]*\]);/s)[1]).includes('/motivational-monday.html'),'Monday page must not be precached');
console.log('PASS: website/PWA Monday reader uses private verified PLUS endpoint, no static audio source, no API precache');

const registry=JSON.parse(read('content/motivational-monday-registry.json'));
const december=registry.messages.find(m=>m.id==='mm-2026-12-07');
assert.ok(december);
assert.equal(december.publication_status,'corrective_text_released');
assert.equal(december.publication_date,'2026-12-07');
assert.equal(december.release_evidence.narration_verified,false);
assert.equal(december.release_evidence.historical_uniqueness_complete,false);
assert.match(page,/id="monday-library"/);
assert.match(page,/edition=mm-2026-12-07#weekly-message/);
assert.match(page,/edition=mm-2026-11-16#weekly-message/);
assert.match(reader,/Object\.hasOwn\(editions,requested\)/);
assert.match(reader,/data\?\.edition_id!==edition/);
assert.doesNotMatch(page,/Perhaps the most precious gift we can give someone/);
assert.doesNotMatch(reader,/Perhaps the most precious gift we can give someone/);
console.log('PASS: dated library previews, allowlisted edition navigation and protected full reflection');

assert.match(page,/id="monday-retry" hidden/);
assert.match(page,/body\.kc-plus-visible \.monday-join-link\{display:none!important\}/);
assert.match(page,/body\.kc-plus-visible \.monday-member-link\{display:inline-flex!important\}/);
assert.match(reader,/retry\?\.addEventListener\('click',load\)/);
assert.match(reader,/if\(loading\|\|document.hidden\|\|navigator.onLine===false\)return/);
console.log('PASS: member-aware navigation and retry preserve protected reader contract');

assert.match(reader,/method:'HEAD',credentials:'same-origin',cache:'no-store',redirect:'error'/);
assert.match(reader,/availability\.status===200/);
assert.match(reader,/Narration is not currently available/);
assert.match(route,/export async function onRequestHead/);
assert.doesNotMatch(page,/after secure PLUS membership launches/);
console.log('PASS: reflection text does not depend on audio availability; no stale membership launch claim');

assert.match(page,/\.layout\.monday-reading\{grid-template-columns:minmax\(0,1fr\)/);
assert.match(reader,/document.createElement\(isQuote\?'blockquote':'p'\)/);
assert.match(reader,/p\.textContent=value/);
assert.match(reader,/d\.authenticated!==true\|\|d\.plus!==true/);
assert.match(reader,/await verifiedKey\(\)!==key/);
assert.match(reader,/localStorage\.setItem\(key,JSON.stringify\(saved.includes\(edition\)/);
assert.match(reader,/window.addEventListener\('pagehide',resetPrivate\)/);
assert.match(reader,/navigator.share\(\{title:metadata.title,url:url.href\}\)/);
assert.doesNotMatch(reader,/navigator.share\([^;]*paragraphs/);
console.log('PASS: protected editorial display, account-scoped device bookmarks and link-only sharing');

const {parseRange,serveMondayAudio}=await import('../functions/api/member/monday/_audio-transport.js');
assert.ok(route.indexOf('if(!access.entitled)return deny(403)')<route.indexOf('return serveMondayAudio('),'audio must follow entitlement checks');
assert.deepEqual(parseRange('bytes=0-2',6),{offset:0,length:3});
assert.deepEqual(parseRange('bytes=-2',6),{offset:4,length:2});
assert.deepEqual(parseRange('bytes=4-',6),{offset:4,length:2});
for(const invalid of ['bytes=6-','bytes=2-1','bytes=-0','bytes=0-1,4-5','bytes=9007199254740992-','items=0-2'])assert.equal(parseRange(invalid,6),null);
const sample=new Uint8Array([1,2,3,4,5,6]);
let gets=0;
const meta={size:sample.length,etag:'fixture-etag'};
const store={head:async()=>meta,get:async(key,options)=>{gets++;assert.equal(options.onlyIf.etagMatches,meta.etag);const part=options.range;return {...meta,range:part,body:part?sample.slice(part.offset,part.offset+part.length):sample};}};
const req=range=>new Request('https://kindelora.pages.dev/api/member/monday/mm-2026-12-07?format=audio',range?{headers:{Range:range}}:{});
const key='editions/mm-2026-12-07.mp3';
let response=await serveMondayAudio(store,key,req(),true);
assert.equal(response.status,200);assert.equal(response.body,null);assert.equal(response.headers.get('content-length'),'6');assert.equal(gets,0);
response=await serveMondayAudio(store,key,req('bytes=1-3'),false);
assert.equal(response.status,206);assert.equal(response.headers.get('content-range'),'bytes 1-3/6');assert.equal(response.headers.get('cache-control'),'private, no-store');assert.deepEqual([...new Uint8Array(await response.arrayBuffer())],[2,3,4]);
response=await serveMondayAudio(store,key,req('bytes=6-'),false);
assert.equal(response.status,416);assert.equal(response.headers.get('content-range'),'bytes */6');assert.equal(gets,1);
response=await serveMondayAudio(store,key,req(),false);
assert.equal(response.status,200);assert.deepEqual([...new Uint8Array(await response.arrayBuffer())],[...sample]);
assert.equal((await serveMondayAudio({...store,head:async()=>null},key,req(),false)).status,404);
assert.equal((await serveMondayAudio({...store,get:async()=>({...meta,etag:'changed',body:sample})},key,req(),false)).status,503);
assert.equal((await serveMondayAudio({...store,get:async()=>({...meta,range:{offset:0,length:2},body:sample})},key,req('bytes=1-3'),false)).status,503);
console.log('PASS: protected narration HEAD, full and partial byte delivery, invalid ranges, missing object and conditional read mismatch; fixture only');

const publication=december.narration_publication;
assert.equal(publication.status,'production_published_authenticated_playback_pending');
assert.equal(publication.release_workflow,47896569158);
assert.equal(publication.audio_sha256,'245177c1c9b26f89bffd69952a98415161f3d3e666889befa531d2fbded23dbe');
assert.equal(publication.production_guest_denial_verified,true);
assert.equal(publication.production_authenticated_playback_verified,false);
assert.equal(publication.physical_installed_app_verified,false);
assert.equal(publication.subjective_listening_score,null);
assert.equal(registry.historical_archive_complete,false);
// Exercise the actual reader in a minimal DOM fixture. No private source or credentials.
const {runInNewContext}=await import('node:vm');
class Element {
 constructor(){this.hidden=false;this.children=[];this.handlers={};this.attrs={};this.textContent='';this.error=null;this.classList={add(){},remove(){}};}
 addEventListener(name,fn){this.handlers[name]=fn;}
 emit(name,event={}){this.handlers[name]?.(event);}
 append(el){this.children.push(el);}
 replaceChildren(){this.children=[];}
 setAttribute(k,v){this.attrs[k]=String(v);}
 getAttribute(k){return this.attrs[k]??null;}
 removeAttribute(k){delete this.attrs[k];}
 set src(value){this.setAttribute('src',value);}
 get src(){return this.getAttribute('src');}
 pause(){}
 load(){this.error=null;}
 closest(){return null;}
}
const elements=Object.fromEntries(['message-text','status','monday-player','monday-retry','narration-audio'].map(id=>[id,new Element()]));
const doc=new Element();doc.hidden=false;doc.getElementById=id=>elements[id]??null;doc.querySelector=()=>null;doc.querySelectorAll=()=>[];doc.createElement=()=>new Element();
const win=new Element(),nav={onLine:true};
let authenticated=true;
const endpoint='/api/member/monday/mm-2026-12-07';
const reqLog=[];
const fixtureFetch=async(url,options)=>{
 reqLog.push([url,options?.method||'GET']);
 if(url===endpoint)return authenticated?new Response(JSON.stringify({edition_id:'mm-2026-12-07',paragraphs:['Synthetic private reflection.']})):new Response(null,{status:401});
 if(url===endpoint+'?format=audio')return new Response(null,{headers:{'content-type':'audio/mpeg'}});
 if(url==='/api/member/entitlement')return new Response(null,{status:401});
 throw Error('Unexpected request');
};
runInNewContext(reader,{document:doc,window:win,navigator:nav,location:{search:'?edition=mm-2026-12-07',origin:'https://kindelora.pages.dev'},URLSearchParams,URL,fetch:fixtureFetch,crypto:globalThis.crypto,TextEncoder});
const settle=async()=>{for(let i=0;i<5;i++)await new Promise(resolve=>setImmediate(resolve));};
await settle();
const media=elements['narration-audio'],playerNode=elements['monday-player'],statusNode=elements.status,privateText=elements['message-text'],retryNode=elements['monday-retry'];
assert.equal(playerNode.hidden,false);assert.equal(media.src,endpoint+'?format=audio');assert.equal(privateText.children[0].textContent,'Synthetic private reflection.');
media.emit('playing');assert.equal(statusNode.textContent,'Narration playing.');
media.error={code:2};media.emit('error');assert.equal(playerNode.hidden,true);assert.equal(media.src,null);assert.equal(privateText.children[0].textContent,'Synthetic private reflection.');assert.equal(retryNode.hidden,false);
const errorStatus=statusNode.textContent;media.emit('ended');assert.equal(statusNode.textContent,errorStatus);
retryNode.emit('click');await settle();assert.equal(playerNode.hidden,false);
doc.hidden=true;doc.emit('visibilitychange');assert.equal(media.src,null);assert.equal(privateText.children.length,0);
const hiddenStatus=statusNode.textContent;media.emit('playing');media.error={code:2};media.emit('error');assert.equal(statusNode.textContent,hiddenStatus);
authenticated=false;doc.hidden=false;doc.emit('visibilitychange');await settle();assert.equal(playerNode.hidden,true);assert.equal(statusNode.textContent,'Sign-in required.');
media.emit('loadedmetadata');assert.equal(statusNode.textContent,'Sign-in required.');
assert.ok(reqLog.some(([u,m])=>u===endpoint+'?format=audio'&&m==='HEAD'));
console.log('PASS: exact publication evidence recorded; actual reader fixture guards late media events, preserves text on error, retries and clears on session loss');

// The default written edition is independent of the pinned audio fixture above.
const written=new Element();
written.hidden=false;
const nodes=Object.fromEntries(Object.keys(elements).map(id=>[id,new Element()]));
written.getElementById=id=>nodes[id]??null;
written.createElement=doc.createElement;
written.querySelector=doc.querySelector;
written.querySelectorAll=doc.querySelectorAll;
const latest='/api/member/monday/mm-2026-12-21';
let checkedAudio=false;
const writtenFetch=async(url,opts)=>{
 if(url===latest)return Response.json({edition_id:'mm-2026-12-21',paragraphs:['Synthetic written edition.']});
 if(url===latest+'?format=audio'&&opts.method==='HEAD')checkedAudio=true;
 return new Response(null,{status:404});
};
runInNewContext(reader,{document:written,window:new Element(),navigator:nav,location:{search:'',origin:'https://kindelora.pages.dev'},URLSearchParams,URL,fetch:writtenFetch,crypto:globalThis.crypto,TextEncoder});
await settle();
assert.equal(checkedAudio,true);
assert.equal(nodes['message-text'].children[0].textContent,'Synthetic written edition.');
assert.equal(nodes['monday-player'].hidden,true);
assert.equal(nodes['narration-audio'].src,null);
assert.equal(nodes.status.textContent,'Verified PLUS reflection loaded. Narration coming later.');
console.log('PASS: default written edition remains readable without a published recording');
