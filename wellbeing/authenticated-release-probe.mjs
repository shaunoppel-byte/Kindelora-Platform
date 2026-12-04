import {validSessionId,categoryOf} from './catalogue-policy.mjs';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {finalDrafts} from './final-draft-register.mjs';
export async function verify({base,allowedOrigin,id,plusCookie,freeCookie,expectedSha256},fetcher=fetch){
 const origin=new URL(base);
 if(origin.protocol!=='https:'||origin.origin!==allowedOrigin||origin.username||origin.password||!validSessionId(id)||!plusCookie||!freeCookie||plusCookie===freeCookie)throw Error('Invalid verification configuration');
 if(expectedSha256!==undefined&&!/^[a-f0-9]{64}$/.test(expectedSha256))throw Error('Invalid expected digest');
 const paths=['/api/wellbeing/access','/api/wellbeing/catalogue?category='+categoryOf(id),'/api/wellbeing/session?id='+id,'/api/wellbeing/audio?id='+id];
 async function request(path,cookie,range){
  const headers={'User-Agent':'KINDELORA-QA/1.0 (+https://kindelora.pages.dev)'};if(cookie)headers.Cookie=cookie;if(range)headers.Range=range;
  const response=await fetcher(new URL(path,origin),{headers,redirect:'error',cache:'no-store'});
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
 const session=await request(paths[2],plusCookie);
 const detail=await session.json();
 if(session.status!==200||detail.ok!==true||detail.session?.id!==id)throw Error('Session unavailable');
 const audio=await request(paths[3],plusCookie,'bytes=0-1023');
 const match=/^bytes 0-(\d+)\/(\d+)$/.exec(audio.headers.get('content-range')||'');
 if(audio.status!==206||audio.headers.get('content-type')!=='audio/mpeg'||!match||Number(match[1])!==Math.min(1023,Number(match[2])-1))throw Error('Audio range failed');
 const bytes=await audio.arrayBuffer();
 if(!bytes.byteLength||bytes.byteLength!==Number(match[1])+1)throw Error('Audio length mismatch');
 let exactMasterVerified=false;
 if(expectedSha256!==undefined){
  const total=Number(match[2]);
  if(!Number.isSafeInteger(total)||total<1||total>8_000_000)throw Error('Unexpected master size');
  const full=await request(paths[3],plusCookie);
  if(full.status!==200||full.headers.get('content-type')!=='audio/mpeg')throw Error('Full master unavailable');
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
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(JSON.stringify(await verify({base:process.env.WELLBEING_PROBE_BASE,allowedOrigin:process.env.WELLBEING_PROBE_ALLOWED_ORIGIN,id:process.env.WELLBEING_PROBE_SESSION,plusCookie:process.env.WELLBEING_PROBE_PLUS_COOKIE,freeCookie:process.env.WELLBEING_PROBE_FREE_COOKIE}),null,2));}
 catch{console.error('Authenticated release verification failed; inspect configuration and deployment privately.');process.exitCode=1;}
}
