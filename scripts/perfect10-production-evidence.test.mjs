import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

// Run the actual sampler in a child process with synthetic files and a fully
// replaced fetch. No production traffic, credentials, or account operations.
const sampler=fileURLToPath(new URL('./perfect10-production-evidence.mjs',import.meta.url));
const files=['index.html','privacy.html','terms.html','contact.html','my-kindelora.html',
 'wellbeing/member-hub.html','manifest.webmanifest','my-kindelora.js','wellbeing/member-hub.mjs',
 'wellbeing/moment-discovery.mjs','wellbeing/private-player.mjs','wellbeing/player-comfort.mjs',
 'kindness-studio.html','wellbeing/listening-collections.html','wellbeing/private-player.html',
 'assets/js/home-membership.mjs','assets/js/kindness-studio-model.mjs','assets/js/kindness-studio.mjs',
 'wellbeing/guided-journeys.mjs','wellbeing/listening-collections.mjs','wellbeing/personal-library.mjs',
 'sw.js','offline.html','assets/js/offline-retry.js','join-kindelora.html','wellbeing-start.html','seren-sample.html'];
const fixture=file=>file.endsWith('.html')?`<html><body>${file}</body></html>`:`fixture:${file}`;
const cases=[['exact',true],['redirect',true],['analytics',true],['retry',true],
 ['stale',false],['missing',false],['external',false],['network',false],['insertion',false]];
for(const [scenario,pass] of cases)test(`acquisition sampler: ${scenario}`,()=>{
 const dir=mkdtempSync(join(tmpdir(),'kin-acquisition-'));
 try{
  const fixtures=Object.fromEntries(files.map(file=>[file,fixture(file)]));
  for(const [file,body] of Object.entries(fixtures)){
   const path=join(dir,file);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,body);
  }
  const setup=`const fixtures=${JSON.stringify(fixtures)};const scenario=${JSON.stringify(scenario)};
let tries=0;
globalThis.setTimeout=(fn)=>{queueMicrotask(fn);return 0;};
globalThis.fetch=async input=>{
 const url=new URL(input);if(url.origin!=='https://kindelora.pages.dev')throw Error('unexpected origin');
 const path=url.pathname;
 const denied={'/api/member/me':401,'/api/wellbeing/access':403,'/api/plus/checkout':503};
 if(Object.hasOwn(denied,path))return new Response('',{status:denied[path],headers:{'cache-control':'no-store'}});
 if(path==='/join-kindelora'&&scenario==='redirect')return new Response('',{status:301,headers:{location:'/join-kindelora.html'}});
 const key=path==='/'?'index.html':path==='/join-kindelora'?'join-kindelora.html':path.slice(1);
 if(!Object.hasOwn(fixtures,key))throw Error('unexpected fixture: '+key);
 let body=fixtures[key];
 if(path==='/seren-sample.html'){
  if(scenario==='stale')body='old revision';
  if(scenario==='missing'||(scenario==='retry'&&tries++===0))return new Response('',{status:404});
  if(scenario==='external')return new Response('',{status:302,headers:{location:'https://example.invalid/'}});
  if(scenario==='network')throw Error('synthetic transport failure');
  if(scenario==='insertion')body=body.replace('</body>','<p>unexpected</p></body>');
  if(scenario==='analytics')body=body.replace('</body>', ${JSON.stringify(`<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"0123456789abcdef0123456789abcdef"}'></script></body>`)});
 }
 return new Response(body,{status:200});
};`;
  const run=spawnSync(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(setup),sampler],{
   cwd:dir,env:{...process.env,GITHUB_STEP_SUMMARY:'',GITHUB_SHA:'synthetic-fixture',GITHUB_EVENT_NAME:'offline-test'},encoding:'utf8',timeout:10000});
  assert.ifError(run.error);
  assert.equal(run.status,pass?0:1,run.stderr+'\n'+run.stdout);
  assert.match(run.stdout,/Observed 10\/10 narrow checks passed/);
  assert.match(run.stdout,/Runtime JS assets \(separate coverage\): 5\/5/);
  assert.match(run.stdout,/New-feature source sample \(separate coverage\): 9\/9/);
  assert.match(run.stdout,/PWA source sample \(separate coverage\): 4\/4/);
  assert.ok(run.stdout.includes(`Public acquisition source sample (separate coverage): ${pass?'4/4':'3/4'} verified.`));
  assert.match(run.stdout,/Full CX score: NOT MEASURED/);
  if(!pass)assert.match(run.stdout,/\| Complimentary SEREN reflection \| FAIL \/ unverified \|/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
