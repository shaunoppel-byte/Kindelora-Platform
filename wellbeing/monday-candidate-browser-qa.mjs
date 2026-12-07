// Native Chromium playback of the exact ephemeral candidate via actual range transport.
// No production authentication, publication, installed-app or listening approval claim.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {serveMondayAudio} from '../functions/api/member/monday/_audio-transport.js';
const root=process.argv[2];
const evidence=JSON.parse(await readFile(join(root,'candidate-evidence.json'),'utf8'));
const audio=await readFile(join(root,'candidate.mp3'));
const source=await readFile(join(root,'edition.json'));
const digest=b=>createHash('sha256').update(b).digest('hex');
assert.equal(evidence.edition,'mm-2026-12-07');
assert.equal(digest(audio),evidence.audioSHA256);
assert.equal(digest(source),evidence.sourceSHA256);
assert.equal(audio.length,evidence.bytes);
assert.equal(evidence.fullDecodeVerified,true);
assert.equal(evidence.published,false);
const key='editions/'+evidence.edition+'.mp3';
const meta={size:audio.length,etag:digest(audio)};
let reads=0;
const store={
 async head(k){assert.equal(k,key);return meta;},
 async get(k,options){assert.equal(k,key);assert.equal(options.onlyIf.etagMatches,meta.etag);reads++;const range=options.range;return {...meta,range,body:range?audio.subarray(range.offset,range.offset+range.length):audio};}
};
const server=createServer(async(req,res)=>{
 try{
  if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});res.end('<audio controls preload="metadata" src="/audio"></audio>');return;}
  if(req.url!=='/audio'||!['GET','HEAD'].includes(req.method)){res.writeHead(404);res.end();return;}
  const response=await serveMondayAudio(store,key,new Request('http://127.0.0.1/audio',{method:req.method,headers:req.headers}),req.method==='HEAD');
  res.writeHead(response.status,Object.fromEntries(response.headers));
  if(!response.body){res.end();return;}
  res.end(Buffer.from(await response.arrayBuffer()));
 }catch{if(!res.headersSent)res.writeHead(500);res.end();}
});
let browser;
try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const before=reads;
 const head=await fetch(origin+'/audio',{method:'HEAD'});
 assert.equal(head.status,200);assert.equal(head.headers.get('content-length'),String(audio.length));assert.equal(reads,before);
 const part=await fetch(origin+'/audio',{headers:{Range:'bytes=0-1023'}});
 assert.equal(part.status,206);assert.equal(part.headers.get('cache-control'),'private, no-store');assert.deepEqual(Buffer.from(await part.arrayBuffer()),audio.subarray(0,1024));
 const {chromium}=await import(process.env.WELLBEING_PLAYWRIGHT_MODULE);
 browser=await chromium.launch({headless:true});
 const results=[];
 for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
  const context=await browser.newContext({viewport});
  try{
   const page=await context.newPage();page.setDefaultTimeout(20000);
   const count=reads;
   await page.goto(origin);
   const player=page.locator('audio');
   await page.waitForFunction(()=>document.querySelector('audio').readyState>=1);
   const duration=await player.evaluate(el=>el.duration);
   assert.ok(Math.abs(duration-evidence.duration)<0.5);
   for(const time of [1,duration/2,duration-5]){
    await player.evaluate(async(el,t)=>{await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Seek timeout')),15000);el.addEventListener('seeked',()=>{clearTimeout(timer);resolve();},{once:true});el.currentTime=t;});await el.play();},time);
    await page.waitForFunction(t=>{const el=document.querySelector('audio');return !el.paused&&!el.error&&el.currentTime>t+0.15;},time);
    await player.evaluate(el=>el.pause());
    assert.equal(await player.evaluate(el=>el.paused),true);
   }
   assert.ok(reads>count,'Native playback did not reach private transport fixture');
   results.push({viewport,nativeBrowserPlayback:true,threeSeekChecks:true,pauseVerified:true});
  }finally{await context.close();}
 }
 const report={audioSHA256:evidence.audioSHA256,sourceSHA256:evidence.sourceSHA256,results,productionVerified:false,installedAppVerified:false,listeningApproved:false};
 await writeFile(join(root,'browser-evidence.json'),JSON.stringify(report),{flag:'wx',mode:0o600});
 console.log('PASS: exact private candidate native playback '+JSON.stringify(report));
}catch{console.error('BLOCKED: exact private narration browser acceptance failed; no private content emitted');process.exitCode=1;}
finally{try{await browser?.close();}finally{server.closeAllConnections();if(server.listening)await new Promise(resolve=>server.close(resolve));}}
