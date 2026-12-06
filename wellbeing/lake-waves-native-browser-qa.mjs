import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const root=process.argv[2];
const evidence=JSON.parse(await readFile(join(root,'evidence.json'),'utf8'));
const audio=await readFile(join(root,'lake-waves.mp3'));
assert.equal(createHash('sha256').update(audio).digest('hex'),evidence.derivative.sha256);
const server=createServer((req,res)=>{
 if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<audio controls preload="metadata" src="/audio"></audio>');return;}
 if(req.url!=='/audio'){res.writeHead(404);res.end();return;}
 const range=req.headers.range;
 const headers={'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Cache-Control':'no-store'};
 if(!range){res.writeHead(200,{...headers,'Content-Length':audio.length});res.end(audio);return;}
 const m=/^bytes=(\d+)-(\d*)$/.exec(range);
 if(!m){res.writeHead(416);res.end();return;}
 const start=Number(m[1]),end=m[2]?Math.min(Number(m[2]),audio.length-1):audio.length-1;
 if(start>end||start>=audio.length){res.writeHead(416,{'Content-Range':'bytes */'+audio.length});res.end();return;}
 res.writeHead(206,{...headers,'Content-Range':'bytes '+start+'-'+end+'/'+audio.length,'Content-Length':end-start+1});res.end(audio.subarray(start,end+1));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 const {chromium}=await import(process.env.WELLBEING_PLAYWRIGHT_MODULE);
 browser=await chromium.launch({headless:true});
 const results=[];
 for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
  const page=await browser.newPage({viewport});
  await page.goto('http://127.0.0.1:'+server.address().port);
  const a=page.locator('audio');
  await page.waitForFunction(()=>document.querySelector('audio').readyState>=1,{},{timeout:20000});
  const duration=await a.evaluate(el=>el.duration);
  assert.ok(Math.abs(duration-evidence.derivative.duration)<0.2);
  for(const time of [1,duration/2,duration-5]){
   await a.evaluate(async(el,t)=>{await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Seek timeout')),15000);el.addEventListener('seeked',()=>{clearTimeout(timer);resolve();},{once:true});el.currentTime=t;});await el.play();},time);
   await page.waitForFunction(t=>{const el=document.querySelector('audio');return !el.paused&&!el.error&&el.currentTime>t+0.15;},time,{timeout:15000});
   await a.evaluate(el=>el.pause());
   assert.equal(await a.evaluate(el=>el.paused),true);
  }
  results.push({viewport,nativeBrowserPlayback:true,threeSeekChecks:true,pauseVerified:true});
  await page.close();
 }
 console.log(JSON.stringify({results,source:evidence.source.sha256,derivative:evidence.derivative.sha256,productionVerified:false,installedAppVerified:false,approved:false}));
}finally{try{await browser?.close();}finally{await new Promise(resolve=>server.close(resolve));}}
