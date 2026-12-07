import {validSessionId,categoryOf} from './catalogue-policy.mjs';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {finalDrafts} from './final-draft-register.mjs';
export async function verify({base,allowedOrigin,id,plusCookie,freeCookie,expectedSha256,expectedBytes,expectedTitle,expectedDuration},fetcher=fetch){
 const origin=new URL(base);
 if(origin.protocol!=='https:'||origin.origin!==allowedOrigin||origin.username||origin.password||!validSessionId(id)||!plusCookie||!freeCookie||plusCookie===freeCookie)throw Error('Invalid verification configuration');
 if(expectedSha256!==undefined&&!/^[a-f0-9]{64}$/.test(expectedSha256))throw Error('Invalid expected digest');
 if(expectedBytes!==undefined&&(!Number.isSafeInteger(expectedBytes)||expectedBytes<1||expectedBytes>64*1024*1024||expectedSha256===undefined))throw Error('Invalid exact master length');
 const paths=['/api/wellbeing/access','/api/wellbeing/catalogue?category='+categoryOf(id),'/api/wellbeing/session?id='+id,'/api/wellbeing/audio?id='+id];
 async function request(path,cookie,range){
  const headers={'User-Agent':'KINDELORA-QA/1.0 (+https://kindelora.pages.dev)'};if(cookie)headers.Cookie=cookie;if(range)headers.Range=range;
  const response=await fetcher(new URL(path,origin),{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(60000)});
  if(!/no-store/i.test(response.headers.get('cache-control')||''))throw Error('Missing no-store: '+path);
  return response;
 }
 for(const [cookie,status] of [[null,401],[freeCookie,403]])for(const path of paths){
  const response=await request(path,cookie);
  if(response.status!==status)throw Error('Denial check failed: '+path);
  const body=await response.json();
  if(body.entitled===true||body.available===true||body.ok===true)throw Error('Unexpected entitlement');
 }
 const gate=await request(paths[0],plusCookie);
 const access=await gate.json();
 if(gate.status!==200||access.entitled!==true||access.available!==true)throw Error('PLUS access failed');
 const catalogue=await request(paths[1],plusCookie);
 const listing=await catalogue.json();
 if(catalogue.status!==200||listing.ok!==true||!listing.sessions?.some(s=>s.id===id))throw Error('Catalogue missing session');
 const listed=listing.sessions.find(s=>s.id===id);
 if(expectedTitle!==undefined&&listed.title!==expectedTitle||expectedDuration!==undefined&&listed.duration!==expectedDuration)throw Error('Published catalogue metadata mismatch');
 const session=await request(paths[2],plusCookie);
 const detail=await session.json();
 if(session.status!==200||detail.ok!==true||detail.session?.id!==id)throw Error('Session unavailable');
 if(expectedTitle!==undefined&&detail.session.title!==expectedTitle||expectedDuration!==undefined&&detail.session.duration!==expectedDuration)throw Error('Published session metadata mismatch');
 const audio=await request(paths[3],plusCookie,'bytes=0-1023');
 const match=/^bytes 0-(\d+)\/(\d+)$/.exec(audio.headers.get('content-range')||'');
 if(audio.status!==206||audio.headers.get('content-type')!=='audio/mpeg'||!match||Number(match[1])!==Math.min(1023,Number(match[2])-1))throw Error('Audio range failed');
 const bytes=await audio.arrayBuffer();
 if(!bytes.byteLength||bytes.byteLength!==Number(match[1])+1)throw Error('Audio length mismatch');
 let exactMasterVerified=false;
 if(expectedSha256!==undefined){
  const total=Number(match[2]);
  if(!Number.isSafeInteger(total)||total<1||(expectedBytes===undefined?total>8_000_000:total!==expectedBytes))throw Error('Unexpected master size');
  const full=await request(paths[3],plusCookie);
  if(full.status!==200||full.headers.get('content-type')!=='audio/mpeg')throw Error('Full master unavailable');
  const declared=full.headers.get('content-length');
  if(declared!==null&&Number(declared)!==total)throw Error('Full master length mismatch');
  const reader=full.body?.getReader();
  if(!reader)throw Error('Missing audio body');
  const hash=createHash('sha256');let size=0;
  try{
   for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>total)throw Error('Master exceeds declared length');hash.update(value);}
  }finally{await reader.cancel();}
  if(size!==total||hash.digest('hex')!==expectedSha256)throw Error('Exact master mismatch');
  exactMasterVerified=true;
 }
 return {...(expectedSha256!==undefined?{exactMasterVerified}:{}),anonymousDenialVerified:true,freeDenialVerified:true,plusSessionVerified:true,plusAudioRangeVerified:true,browserPlaybackVerified:false,installedPwaVerified:false};
}
export async function verifyCombined(config,fetcher=fetch){
 const results=[];
 for(const p of finalDrafts){
  const r=await verify({...config,id:p.id,expectedSha256:p.sha256},fetcher);
  if(!r.exactMasterVerified)throw Error('Missing exact master proof');
  results.push({id:p.id,...r});
 }
 return {sessions:results,browserPlaybackVerified:false,installedPwaVerified:false};
}

export async function firstExpansionPins(){
 const review=JSON.parse(await readFile(new URL('./first-expansion-source-review.json',import.meta.url),'utf8'));
 const evidence=JSON.parse(await readFile(new URL('./nps-batch-02-technical-evidence.json',import.meta.url),'utf8'));
 const expectedIds=['soundscapes-02','soundscapes-03','soundscapes-04'];
 if(review.browserRun!==47573666499||review.acquisitionRun!==47571506003||!Array.isArray(review.selected)||review.selected.length!==3||!Array.isArray(evidence.recordings))throw Error('Unexpected first expansion evidence');
 const added=review.selected.map((r,i)=>{
  const p=evidence.recordings.find(e=>e.candidate===r.candidate);
  if(r.id!==expectedIds[i]||!p||p.fullDecodeVerified!==true||p.durationEligible!==true||p.codec!=='mp3'||!Number.isSafeInteger(p.sourceBytes)||p.sourceBytes<1||p.sourceBytes>64*1024*1024||!(/^[a-f0-9]{64}$/).test(p.sourceSha256)||!Number.isFinite(p.duration)||p.duration<1||p.duration>3600||typeof r.title!=='string'||!r.title.trim())throw Error('Invalid first expansion pin');
  return {id:r.id,title:r.title,duration:Math.round(p.duration),sha256:p.sourceSha256,expectedBytes:p.sourceBytes};
 });
 if(added.reduce((total,p)=>total+p.expectedBytes,0)>75_000_000)throw Error('Expansion exceeds approved reserve');
 return [...finalDrafts,...added];
}
export async function verifyFirstExpansion(config,fetcher=fetch){
 const results=[];
 for(const p of await firstExpansionPins()){
  const r=await verify({...config,id:p.id,expectedSha256:p.sha256,expectedBytes:p.expectedBytes,expectedTitle:p.title,expectedDuration:p.duration},fetcher);
  if(!r.exactMasterVerified)throw Error('Missing exact master proof');
  results.push({id:p.id,...r});
 }
 return {sessions:results,browserPlaybackVerified:false,installedPwaVerified:false};
}
export async function secondExpansionPins(){
 const base=await firstExpansionPins();
 const review=JSON.parse(await readFile(new URL('./expansion-batch-03.json',import.meta.url),'utf8'));
 const evidence=JSON.parse(await readFile(new URL('./nps-batch-02-technical-evidence.json',import.meta.url),'utf8'));
 const row=review.selected?.[0],p=evidence.recordings.find(r=>r.candidate==='moraine-evening');
 if(review.liveBaseline?.releaseRun!==47619284965||review.selected?.length!==1||row.id!=='soundscapes-05'||row.candidate!=='moraine-evening'||p?.sourceSha256!=='8fd2ad1bbffd4656af6d3083016b0d7122046a1577e596179d01ba5407f62bb9'||p.sourceBytes!==6857952||p.duration!==239.304||p.fullDecodeVerified!==true)throw Error('Unexpected second expansion pin');
 return [...base,{id:row.id,title:row.title,duration:Math.round(p.duration),sha256:p.sourceSha256,expectedBytes:p.sourceBytes}];
}
export async function verifySecondExpansion(config,fetcher=fetch){
 const results=[];
 for(const p of await secondExpansionPins()){
  const r=await verify({...config,id:p.id,expectedSha256:p.sha256,expectedBytes:p.expectedBytes,expectedTitle:p.title,expectedDuration:p.duration},fetcher);
  if(!r.exactMasterVerified)throw Error('Missing exact master proof');
  results.push({id:p.id,...r});
 }
 return {sessions:results,browserPlaybackVerified:false,installedPwaVerified:false};
}
export async function thirdExpansionPins(){
 const base=await secondExpansionPins();
 const review=JSON.parse(await readFile(new URL('./third-expansion-source-review.json',import.meta.url),'utf8'));
 const pins=JSON.parse(await readFile(new URL('./batch-03-technical-evidence.json',import.meta.url),'utf8')).recordings;
 const expected=[['soundscapes-06','medicine-bow-tundra','75fa655fe2ef7e3f8e0fa8b49477a819c46056af928f58cd25e70120c152093c',9682592],['soundscapes-07','gem-lake-wind','aa4bd8042d04eb6b956bc1721fe6856145526bda5ff89edd8bc78559cd38451c',8602680]];
 if(review.baseline?.releaseRun!==47622973371||review.browserRun!==47624977955||review.selected?.length!==2)throw Error('Unexpected third expansion review');
 const added=review.selected.map((r,i)=>{
  const [id,candidate,digest,size]=expected[i],p=pins.find(x=>x.candidate===candidate);
  if(r.id!==id||r.candidate!==candidate||p?.sourceSha256!==digest||p.sourceBytes!==size||p.fullDecodeVerified!==true||!Number.isFinite(p.duration)||p.duration<120||p.duration>3600)throw Error('Unexpected third expansion pin');
  return {id,title:r.title,duration:Math.round(p.duration),sha256:digest,expectedBytes:size};
 });
 return [...base,...added];
}
export async function verifyThirdExpansion(config,fetcher=fetch){
 const results=[];
 for(const p of await thirdExpansionPins()){
  const r=await verify({...config,id:p.id,expectedSha256:p.sha256,expectedBytes:p.expectedBytes,expectedTitle:p.title,expectedDuration:p.duration},fetcher);
  if(!r.exactMasterVerified)throw Error('Missing exact master proof');
  results.push({id:p.id,...r});
 }
 return {sessions:results,browserPlaybackVerified:false,installedPwaVerified:false};
}
export async function fourthExpansionPins(){
 const base=await thirdExpansionPins();
 const review=JSON.parse(await readFile(new URL('./fourth-expansion-source-review.json',import.meta.url),'utf8'));
 const pins=JSON.parse(await readFile(new URL('./batch-03-technical-evidence.json',import.meta.url),'utf8')).recordings;
 const r=review.selected?.[0],p=pins.find(x=>x.candidate==='moraine-wetland-dawn');
 if(review.baseline?.releaseRun!==47628028489||review.browserRun!==47624977955||review.selected?.length!==1||r.id!=='soundscapes-08'||r.candidate!=='moraine-wetland-dawn'||p?.sourceSha256!=='a11fce483695007dc6c97e69b07b988a46d2a6b2e8a1557eb91520b72e6fe53a'||p.sourceBytes!==15249056||p.duration!==635.376||p.fullDecodeVerified!==true)throw Error('Unexpected fourth expansion pin');
 return [...base,{id:r.id,title:r.title,duration:Math.round(p.duration),sha256:p.sourceSha256,expectedBytes:p.sourceBytes}];
}
export async function verifyFourthExpansion(config,fetcher=fetch){
 const results=[];
 for(const p of await fourthExpansionPins()){
  const r=await verify({...config,id:p.id,expectedSha256:p.sha256,expectedBytes:p.expectedBytes,expectedTitle:p.title,expectedDuration:p.duration},fetcher);
  if(!r.exactMasterVerified)throw Error('Missing exact master proof');
  results.push({id:p.id,...r});
 }
 return {sessions:results,browserPlaybackVerified:false,installedPwaVerified:false};
}
export async function fifthExpansionPins(){
 const base=await fourthExpansionPins();
 const r=JSON.parse(await readFile(new URL('./fifth-expansion-source-review.json',import.meta.url),'utf8'));
 if(base.length!==13||r.baseline?.releaseRun!==47641515673||r.qaRun!==47858534172||r.id!=='soundscapes-09'||r.title!=='Gentle Waves at Lake Ontario'||r.derivativeSha256!=='d52351a28e95e72ad2ac74ad80025c6f60130f9f08316e126e890df42287816a'||r.derivativeBytes!==11482427||r.duration!==287.033469)throw Error('Unexpected fifth expansion pin');
 return [...base,{id:r.id,title:r.title,duration:Math.round(r.duration),sha256:r.derivativeSha256,expectedBytes:r.derivativeBytes}];
}
export async function verifyFifthExpansion(config,fetcher=fetch){
 const results=[];
 for(const p of await fifthExpansionPins()){
  const r=await verify({...config,id:p.id,expectedSha256:p.sha256,expectedBytes:p.expectedBytes,expectedTitle:p.title,expectedDuration:p.duration},fetcher);
  if(!r.exactMasterVerified)throw Error('Missing exact master proof');
  results.push({id:p.id,...r});
 }
 return {sessions:results,browserPlaybackVerified:false,installedPwaVerified:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(JSON.stringify(await verify({base:process.env.WELLBEING_PROBE_BASE,allowedOrigin:process.env.WELLBEING_PROBE_ALLOWED_ORIGIN,id:process.env.WELLBEING_PROBE_SESSION,plusCookie:process.env.WELLBEING_PROBE_PLUS_COOKIE,freeCookie:process.env.WELLBEING_PROBE_FREE_COOKIE}),null,2));}
 catch{console.error('Authenticated release verification failed; inspect configuration and deployment privately.');process.exitCode=1;}
}
