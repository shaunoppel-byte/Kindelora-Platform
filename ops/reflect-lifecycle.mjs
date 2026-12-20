// Native Chromium lifecycle test. Playwright emulates foreground focus on its
// pages, so use the bundled browser directly with a private pipe and a fresh
// temporary profile. No TCP control port, external page or live account.
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const profile=await mkdtemp(join(tmpdir(),'reflect-pause-'));
const app=spawn(process.env.BROWSER_BIN||chromium.executablePath(),[
 '--headless=new','--no-sandbox','--disable-background-networking','--no-first-run','--no-default-browser-check',
 '--disable-extensions','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND',
 '--user-data-dir='+profile,'--remote-debugging-pipe','about:blank'
],{stdio:['ignore','ignore','ignore','pipe','pipe']});
const exited=once(app,'exit');
let sequence=0,buffer='';
const pending=new Map();
function send(method,params={},sessionId){
 return new Promise((resolve,reject)=>{
  const id=++sequence;
  const timer=setTimeout(()=>{pending.delete(id);reject(Error('Lifecycle timeout: '+method))},12000);
  pending.set(id,message=>{
   clearTimeout(timer);
   if(message.error)reject(Error('Chromium failed: '+method));
   else resolve(message.result);
  });
  app.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
 });
}
app.stdio[4].setEncoding('utf8');
app.stdio[4].on('data',chunk=>{
 buffer+=chunk;
 const messages=buffer.split('\0');
 buffer=messages.pop();
 for(const data of messages){
  if(!data)continue;
  const message=JSON.parse(data);
  pending.get(message.id)?.(message);
  pending.delete(message.id);
 }
});
try{
 const {targetId}=await send('Target.createTarget',{url:'about:blank'});
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
 const page=(method,params)=>send(method,params,sessionId);
 const evaluate=async expression=>{
  const answer=await page('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(answer.exceptionDetails)throw Error('Synthetic lifecycle evaluation failed');
  return answer.result.value;
 };
 const source=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
 const html=(await source('wellbeing/reflect-journal.html')).replace(/<link[^>]*>|<script[^>]*><\/script>/g,'');
 const script=await source('assets/js/reflect-journal.js');
 const local=join(profile,'fixture.html');
 await writeFile(local,html);
 await page('Page.navigate',{url:pathToFileURL(local).href});
 for(let attempt=0;attempt<100;attempt++){
  if(await evaluate("document.readyState==='complete'&&!!document.getElementById('journal-panel')"))break;
  await new Promise(resolve=>setTimeout(resolve,25));
 }
 // The temporary file has no account or persistent storage. Return only
 // deterministic synthetic responses. No password, session or vault is issued.
 await evaluate(`
 window.events=[];window.reads=0;
 for(const name of ['freeze','resume','visibilitychange'])document.addEventListener(name,()=>events.push(name));
 window.fetch=async path=>{
  if(path==='/api/member/entitlement')return Response.json({authenticated:true,plus:true});
  if(path==='/api/reflect/read'){reads++;return Response.json({available:false})}
  throw Error('Unexpected request');
 };
 ${script}
 new Promise(resolve=>setTimeout(()=>resolve(true),0))`);
 // A not-yet-confirmed recovery code must disappear on suspension.
 const prepare=await evaluate(`(()=>{
  const el=id=>document.getElementById(id);
  if(el('setup-panel').hidden)return false;
  el('create-vault').click();
  el('backup-copy').value=el('recovery-code').textContent;
  return el('backup-copy').value.length===48;
 })()`);
 assert.equal(prepare,true);
 const foreground=await send('Target.createTarget',{url:'about:blank'});
 await send('Target.activateTarget',{targetId:foreground.targetId});
 await page('Page.setWebLifecycleState',{state:'frozen'});
 await page('Page.setWebLifecycleState',{state:'active'});
 await send('Target.activateTarget',{targetId});
 await send('Target.closeTarget',{targetId:foreground.targetId});
 const result=await evaluate(`new Promise(resolve=>{
  const el=id=>document.getElementById(id);
  let tries=0;
  function check(){
   if((reads<2||el('setup-panel').hidden)&&++tries<100)return setTimeout(check,20);
   resolve({events,reads,cleared:!el('backup-copy').value&&!el('recovery-code').textContent,
    locked:el('journal-panel').hidden&&el('confirm-vault').disabled,
    fresh:!el('setup-panel').hidden});
  }
  check();
 })`);
 console.log('Native Chromium lifecycle',result);
 assert.ok(result.events.includes('freeze')&&result.events.indexOf('resume')>result.events.indexOf('freeze'));
 assert.ok(result.reads>=2&&result.cleared&&result.locked&&result.fresh);
}finally{
 if(app.exitCode===null&&app.signalCode===null)app.kill();
 await exited;
 await rm(profile,{recursive:true,force:true,maxRetries:3});
}
