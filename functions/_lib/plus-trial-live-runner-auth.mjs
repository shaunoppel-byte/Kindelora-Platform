// Trust only GitHub-issued short-lived tokens for the one reviewed main workflow.
// No shared secret, caller-controlled JWKS URL or user-provided mandate.
// Repository metadata verified: public, ID 1445369496, owner ID 341908540.
// Public forks and pull-request events cannot satisfy this exact signed identity.
const issuer='https://token.actions.githubusercontent.com',repo='shaunoppel-byte/Kindelora-Platform',aud='kin-trial-reconciliation-v1',workflow=repo+'/.github/workflows/plus-trial-periodic-reconciliation.yml@refs/heads/main';
const bytes=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const decode=s=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes(s)));
const subjects=['repo:'+repo+':ref:refs/heads/main','repo:shaunoppel-byte@341908540/Kindelora-Platform@1445369496:ref:refs/heads/main'];
// GitHub introduced immutable default subjects on July 15, 2026.
// Both exact formats are safe because separate signed repository and owner IDs are mandatory.
export async function inspectReconciliationRunner(header,{clock=()=>Date.now(),fetchImpl=fetch,allowPush=false}={}){
 try{
  if(typeof header!=='string'||header.length>12000||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(header))return 'token_format';
  const [h,p,s]=header.slice(7).split('.'),head=decode(h),c=decode(p),now=Math.floor(clock()/1000);
  if(head.alg!=='RS256'||typeof head.kid!=='string'||head.kid.length>128||head.jku||head.jwk||head.x5u||head.crit)return 'token_header';
  if(c.iss!==issuer)return 'issuer';
  if(c.aud!==aud)return 'audience';
  if(c.repository!==repo||c.repository_id!=='1445369496'||c.repository_owner_id!=='341908540')return 'repository_identity';
  if(c.workflow_ref!==workflow)return 'workflow_ref';
  if(c.ref!=='refs/heads/main'||c.ref_type!=='branch')return 'branch';
  if(!['schedule','workflow_dispatch',...(allowPush?['push']:[])].includes(c.event_name))return 'event';
  if(!subjects.includes(c.sub))return 'subject';
  if(c.runner_environment!=='github-hosted'||c.repository_visibility!=='public')return 'runner_or_visibility';
  if(![c.exp,c.iat,c.nbf,now].every(Number.isSafeInteger)||c.exp<=now||c.nbf>now+10||c.iat>now+10||now-c.iat>300||c.exp-c.iat>600||c.exp<=c.iat)return 'token_time';
  const r=await fetchImpl(issuer+'/.well-known/jwks',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000),headers:{Accept:'application/json'}});
  if(r.status!==200||!r.ok)return 'key_fetch';
  const reader=r.body?.getReader();if(!reader)return 'key_body';const chunks=[];let total=0;
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>65536){await reader.cancel();return 'key_size';}chunks.push(value);}
  const raw=new Uint8Array(total);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.byteLength;}
  const keys=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)).keys;
  if(!Array.isArray(keys))return 'key_set';
  const matches=keys.filter(k=>k.kid===head.kid&&k.kty==='RSA'&&k.use==='sig'&&(!k.alg||k.alg==='RS256'));
  if(matches.length!==1)return 'key_match';
  const key=await crypto.subtle.importKey('jwk',{kty:'RSA',n:matches[0].n,e:matches[0].e,alg:'RS256',ext:true},{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,bytes(s),new TextEncoder().encode(h+'.'+p))?'verified':'signature';
 }catch{return 'verification_exception';}
}

export async function verifyReconciliationRunner(header,options){return await inspectReconciliationRunner(header,options)==='verified';}
