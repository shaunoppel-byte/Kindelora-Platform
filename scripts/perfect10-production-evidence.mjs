// Read-only production sample. Never infer a full CX score from smoke tests.
import {readFileSync,appendFileSync} from 'node:fs';
import {compareDocument} from './perfect10-document-compare.mjs';
const base='https://kindelora.pages.dev';
const routes=[['Homepage','/','index.html'],['Privacy','/privacy.html','privacy.html'],['Terms','/terms.html','terms.html'],['Contact','/contact.html','contact.html'],['Member sanctuary shell','/my-kindelora.html','my-kindelora.html'],['Wellbeing shell','/wellbeing/member-hub.html','wellbeing/member-hub.html'],['Installed app manifest','/manifest.webmanifest','manifest.webmanifest']];
const runtimeAssets=['my-kindelora.js','wellbeing/member-hub.mjs','wellbeing/moment-discovery.mjs','wellbeing/private-player.mjs','wellbeing/player-comfort.mjs'];
const featureRoutes=[['Kindness Studio','/kindness-studio.html','kindness-studio.html'],['Listening collections','/wellbeing/listening-collections.html','wellbeing/listening-collections.html'],['Private player shell','/wellbeing/private-player.html','wellbeing/private-player.html']];
const featureAssets=['assets/js/home-membership.mjs','assets/js/kindness-studio-model.mjs','assets/js/kindness-studio.mjs','wellbeing/guided-journeys.mjs','wellbeing/listening-collections.mjs','wellbeing/personal-library.mjs'];
const pwaAssets=['sw.js','manifest.webmanifest','offline.html','assets/js/offline-retry.js'];
async function get(path){
 let u=new URL(path,base);
 for(let i=0;i<3;i++){const res=await fetch(u,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(10000)});if([301,302,303,307,308].includes(res.status)){u=new URL(res.headers.get('location'),u);if(u.origin!==base)throw Error('external redirect');continue;}return res;}
 throw Error('redirect limit');
}
async function inspect(){
 const results=await Promise.all(routes.map(async([label,path,file])=>{try{const res=await get(path);const actual=await res.text();const expected=readFileSync(file,'utf8');return {label,...compareDocument(expected,actual,res.status)};}catch{return {label,pass:false,transportOrReadError:true};}}));
 const checks=await Promise.all([['Anonymous account denied','/api/member/me',[401]],['Anonymous Wellbeing denied','/api/wellbeing/access',[401,403]],['Checkout GET non-operative','/api/plus/checkout',[503]]].map(async([label,path,allowed])=>{try{const res=await get(path);return {label,pass:allowed.includes(res.status)&&/no-store/i.test(res.headers.get('cache-control')||'')};}catch{return {label,pass:false};}}));
 const assets=await Promise.all(runtimeAssets.map(async file=>{try{const res=await get('/'+file),actual=await res.text(),expected=readFileSync(file,'utf8');return {label:file,runtimeAsset:true,pass:res.status===200&&actual===expected,status:res.status};}catch{return {label:file,runtimeAsset:true,pass:false};}}));
 const featureDocs=await Promise.all(featureRoutes.map(async([label,path,file])=>{try{const res=await get(path),actual=await res.text(),expected=readFileSync(file,'utf8');return {label,featureSample:true,...compareDocument(expected,actual,res.status)};}catch{return {label,featureSample:true,pass:false};}}));
 const featureJS=await Promise.all(featureAssets.map(async file=>{try{const res=await get('/'+file),actual=await res.text(),expected=readFileSync(file,'utf8');return {label:file,featureSample:true,pass:res.status===200&&actual===expected,status:res.status};}catch{return {label:file,featureSample:true,pass:false};}}));
 const pwa=await Promise.all(pwaAssets.map(async file=>{try{const res=await get('/'+file),actual=await res.text(),expected=readFileSync(file,'utf8');const comparison=file.endsWith('.html')?compareDocument(expected,actual,res.status):{pass:res.status===200&&actual===expected,status:res.status};return {label:'PWA '+file,pwaSample:true,...comparison};}catch{return {label:'PWA '+file,pwaSample:true,pass:false};}}));
 return [...results,...checks,...assets,...featureDocs,...featureJS,...pwa];
}
let results;
for(let i=0;i<5;i++){results=await inspect();if(results.every(r=>r.pass)||i===4)break;await new Promise(r=>setTimeout(r,15000));}
const historical=results.filter(r=>!r.runtimeAsset&&!r.featureSample&&!r.pwaSample),assets=results.filter(r=>r.runtimeAsset),features=results.filter(r=>r.featureSample),pwa=results.filter(r=>r.pwaSample);
const n=historical.filter(r=>r.pass).length,assetPass=assets.filter(r=>r.pass).length,featurePass=features.filter(r=>r.pass).length,pwaPass=pwa.filter(r=>r.pass).length;
const exact=historical.filter(r=>r.pass&&r.comparison==='exact').length;
const equivalent=historical.filter(r=>r.pass&&r.comparison==='analytics-insertion-equivalent').length;
const report=['# Perfect 10 production evidence sample','Expected source revision: '+(process.env.GITHUB_SHA||'unknown'),'Trigger: '+(process.env.GITHUB_EVENT_NAME||'manual'),'Observed '+n+'/10 narrow checks passed. This is NOT a customer experience rating.','Document checks: '+exact+' byte-exact, '+equivalent+' source-equivalent after strictly validated Cloudflare analytics insertion.','Runtime JS assets (separate coverage): '+assetPass+'/'+assets.length+' byte-exact.','New-feature source sample (separate coverage): '+featurePass+'/'+features.length+' verified.','PWA source sample (separate coverage): '+pwaPass+'/'+pwa.length+' verified.','| Read-only sample | Result |','|---|---|',...results.map(r=>'| '+r.label+' | '+(r.pass?(r.comparison==='analytics-insertion-equivalent'?'PASS (analytics insertion only)':r.comparison==='exact'?'PASS (exact)':'PASS'):'FAIL / unverified')+' |'),'','Full CX score: NOT MEASURED. Matching sampled files is not proof of entire deployed revision.','Outstanding evidence: authenticated free and PLUS journeys, real checkout handoff and settlement, installed PWA, actual device accessibility, content listening quality, customer usability feedback, and field Core Web Vitals.','No charges, secrets, account mutations or sensitive telemetry.'].join('\n');
console.log(report);
// Report only strict, proven source-equivalence; unrecognized transformations remain failed.
for(const r of results.filter(x=>!x.pass||x.comparison==='analytics-insertion-equivalent'))console.log('EVIDENCE_DIAGNOSTIC '+JSON.stringify(r));if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,report+'\n');
if(n!==10||assetPass!==assets.length||featurePass!==features.length||pwaPass!==pwa.length)process.exitCode=1;
