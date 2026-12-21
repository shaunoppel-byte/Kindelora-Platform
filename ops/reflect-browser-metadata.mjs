// Measure browser-generated fetch metadata before the offline Pages harness.
// Only the shipped trial form and disposable synthetic responses are served.
// No credentials, request logs, Cloudflare calls or live accounts.
import {createServer} from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const resources=new Map([
 ['/complimentary-pass.html','text/html'],
 ['/assets/js/complimentary-pass.js','text/javascript'],
 ['/assets/css/complimentary-pass.css','text/css']
]);

export async function measureFetchMetadata(browser){
 const evidence=new Map(),methods=[];
 let local,failed=false,active=false;
 const server=createServer(async(req,res)=>{
  res.setHeader('cache-control','no-store');
  res.setHeader('content-security-policy',"default-src 'self'; frame-ancestors 'none'; form-action 'none'");
  try{
   if(!local||req.headers.host!==local.host||req.headers.cookie||req.headers.authorization)throw Error();
   if(req.method==='GET'&&resources.has(req.url)){
    res.setHeader('content-type',resources.get(req.url)+'; charset=utf-8');
    return res.end(readFileSync(new URL('..'+req.url,import.meta.url)));
   }
   if(req.url!=='/api/member/complimentary-trial'){
    res.writeHead(404);return res.end();
   }
   assert.equal(req.headers['sec-fetch-site'],'same-origin');
   assert.equal(req.headers['sec-fetch-dest'],'empty');
   assert.equal(req.headers.referer,local.href+'complimentary-pass.html');
   if(req.method==='POST'){
    assert.equal(req.headers.origin,local.origin);
    let payload='';
    for await(const chunk of req){
     payload+=chunk;
     if(payload.length>1024)throw Error();
    }
    const data=JSON.parse(payload);
    assert.equal(data.action,active?'end':'start');
    assert.equal(data.confirmed,true);
    assert.equal(data.expectedMemberId,'offline-metadata-only');
    assert.equal(data.termsVersion,'kin-card-free-trial-v1');
    active=!active;
   }else assert.equal(req.method,'GET');
   methods.push(req.method);
   evidence.set(req.method,req.headers['sec-fetch-site']);
   res.setHeader('content-type','application/json');
   res.end(JSON.stringify({state:active?'active':methods.length===1?'eligible':'ended',
    memberId:'offline-metadata-only',termsVersion:'kin-card-free-trial-v1',expiresAtMs:Date.now()+604800000}));
  }catch{
   failed=true;res.writeHead(400);res.end();
  }
 });
 const ctx=await browser.newContext({serviceWorkers:'block'});
 try{
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  local=new URL('http://127.0.0.1:'+server.address().port);
  const page=await ctx.newPage();
  page.setDefaultTimeout(6000);
  await page.goto(local.href+'complimentary-pass.html');
  await page.locator('#pass-start input').check();
  await page.locator('#pass-start button').click();
  await page.locator('#pass-active summary').click();
  await page.locator('#pass-end input').check();
  await page.locator('#pass-end button').click();
  await page.locator('#pass-expired').waitFor();
  assert.equal(failed,false);
  assert.deepEqual(methods,['GET','POST','POST']);
  console.log('PASS native Chromium same-origin fetch metadata for status, start and end on loopback');
  return evidence;
 }finally{
  await ctx.close();
  server.closeAllConnections();
  server.close();
 }
}
