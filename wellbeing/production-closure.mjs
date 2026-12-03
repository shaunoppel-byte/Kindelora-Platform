import {pathToFileURL} from 'node:url';
export async function probe(base,fetcher=fetch){
 const origin=new URL(base);
 if(origin.protocol!=='https:')throw Error('HTTPS required');
 const checks=[];
 for(const path of ['/api/wellbeing/access','/api/wellbeing/catalogue?category=sleep','/api/wellbeing/session?id=sleep-01','/api/wellbeing/audio?id=sleep-01']){
  const r=await fetcher(new URL(path,origin),{redirect:'error',cache:'no-store'});
  if(![401,403,503].includes(r.status)||!/no-store/i.test(r.headers.get('cache-control')||''))throw Error('Anonymous protection failed: '+path);
  checks.push({path,status:r.status});
 }
 for(const path of ['/wellbeing/member-hub.html','/wellbeing/private-player.html','/sw.js']){
  const r=await fetcher(new URL(path,origin),{redirect:'error',cache:'no-store'});
  if(!r.ok)throw Error('Missing deployed asset: '+path);
  checks.push({path,status:r.status});
 }
 return {checks,anonymousProtectionVerified:true,authenticatedPlaybackVerified:false,installedPwaVerified:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(await probe(process.argv[2]),null,2));
