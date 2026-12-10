// Trust only GitHub-issued short-lived tokens for the one reviewed main workflow.
// No shared secret, caller-controlled JWKS URL or user-provided mandate.
// Repository metadata verified: public, ID 1445369496, owner ID 341908540.
// Public forks and pull-request events cannot satisfy this exact signed identity.
const issuer='https://token.actions.githubusercontent.com',repo='shaunoppel-byte/Kindelora-Platform',aud='kin-founder-alert-scheduler-v1',workflow=repo+'/.github/workflows/founder-alert-scheduler.yml@refs/heads/main';
const bytes=s=>{const b=s.replaceAll('-','+').replaceAll('_','/');return Uint8Array.from(atob(b.padEnd(Math.ceil(b.length/4)*4,'=')),c=>c.charCodeAt(0));};
const decode=s=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes(s)));
const subjects=['repo:'+repo+':ref:refs/heads/main','repo:shaunoppel-byte@341908540/Kindelora-Platform@1445369496:ref:refs/heads/main'];
// GitHub introduced immutable default subjects on July 15, 2026.
// Both exact formats are safe because separate signed repository and owner IDs are mandatory.
export async function inspectFounderAlertScheduler(header,{clock=()=>Date.now(),fetchImpl=fetch,requiredEvent}={}){
 try{
  if(typeof header!=='string'||header.length>12000||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(header))return 'token_format';
  const [h,p,s]=header.slice(7).split('.'),head=decode(h),c=decode(p),now=Math.floor(clock()/1000);
  if(head.alg!=='RS256'||typeof head.kid!=='string'||head.kid.length>128||head.jku||head.jwk||head.x5u||head.crit)return 'token_header';
  if(c.iss!==issuer)return 'issuer';
  if(c.aud!==aud)return 'audience';
  if(c.repository!==repo||c.repository_id!=='1445369496'||c.repository_owner_id!=='341908540')return 'repository_identity';
  if(c.workflow_ref!==workflow)return 'workflow_ref';
  if(c.ref!=='refs/heads/main'||c.ref_type!=='branch')return 'branch';
  if(!['schedule','workflow_dispatch'].includes(c.event_name)||(requiredEvent!==undefined&&c.event_name!==requiredEvent))return 'event';
  if(!subjects.includes(c.sub))return 'subject';
  if(c.runner_environment!=='github-hosted'||c.repository_visibility!=='public')return 'runner_or_visibility';
  if(![c.exp,c.iat,c.nbf,now].every(Number.isSafeInteger)||c.exp<=now||c.nbf>now+10||c.iat>now+10||now-c.iat>300||c.exp-c.iat>600||c.exp<=c.iat)return 'token_time';
  // Pages compatibility dates may predate fetch_redirect_error/cache_option_enabled.
  // Manual redirect still rejects every non-200, never follows a redirect.
  let r;try{r=await fetchImpl(issuer+'/.well-known/jwks',{redirect:'manual',signal:AbortSignal.timeout(5000),headers:{Accept:'application/json','Cache-Control':'no-cache','Pragma':'no-cache'}});}catch{return 'key_fetch_exception';}
  if(r.status!==200||!r.ok)return 'key_fetch';
  const reader=r.body?.getReader();if(!reader)return 'key_body';const chunks=[];let total=0;
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>65536){await reader.cancel();return 'key_size';}chunks.push(value);}
  const raw=new Uint8Array(total);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.byteLength;}
  const keys=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)).keys;
  if(!Array.isArray(keys))return 'key_set';
  const matches=keys.filter(k=>k.kid===head.kid&&k.kty==='RSA'&&k.use==='sig'&&(!k.alg||k.alg==='RS256'));
  if(matches.length!==1)return 'key_match';
  let key;try{key=await crypto.subtle.importKey('jwk',{kty:'RSA',n:matches[0].n,e:matches[0].e,alg:'RS256',ext:true},{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);}catch{return 'key_import';}
  try{return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,bytes(s),new TextEncoder().encode(h+'.'+p))?'verified':'signature';}catch{return 'signature_exception';}
 }catch{return 'verification_exception';}
}

export async function verifyFounderAlertScheduler(header,options){return await inspectFounderAlertScheduler(header,options)==='verified';}
