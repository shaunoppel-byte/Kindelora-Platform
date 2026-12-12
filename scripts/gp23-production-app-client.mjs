import {createPrivateKey, sign} from 'node:crypto';
import {PRODUCTION_GATE} from './gp23-trusted-check-publisher.mjs';

const repositoryId=1445369496, root='/repos/'+PRODUCTION_GATE.repository;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
const allowedRead=/^\/(?:pulls\/\d+(?:\/files|\/reviews)?|branches\/main|rulesets(?:\/\d+)?|compare\/[a-f0-9]{40}\.\.\.[a-f0-9]{40}|commits\/[a-f0-9]{40}\/check-runs|actions\/runs|actions\/workflows\/\d+|actions\/runs\/\d+\/jobs|git\/commits\/[a-f0-9]{40}|git\/trees\/[a-f0-9]{40}|git\/blobs\/[a-f0-9]{40})(?:\?[a-zA-Z0-9_=&%-]+)?$/;
const permissions=Object.freeze({checks:'write',contents:'read',actions:'read',pull_requests:'read',metadata:'read'});

// Not a service entry point. Use only in an isolated owner-controlled worker
// with reviewed code and protected secrets, never from PR-controlled workflows.
export async function connectProductionApp({privateKey,fetchImpl=fetch,now=()=>Date.now()}={}){
 if(typeof privateKey!=='string'||!privateKey.trim()||typeof fetchImpl!=='function')throw Error('Missing production App credentials or transport');
 async function request(path,token,method='GET',body){
  let r;
  try{r=await fetchImpl('https://api.github.com'+path,{method,redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'oppel-release-gate',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});}
  catch{throw Error('GitHub transport failure');}
  if(!r.ok)throw Error('GitHub API '+method+' HTTP '+r.status);
  try{return await r.json();}catch{throw Error('GitHub response invalid');}
 }
 const epoch=Math.floor(now()/1000);
 if(!positive(epoch))throw Error('Invalid clock');
 const unsigned=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iat:epoch-60,exp:epoch+540,iss:String(PRODUCTION_GATE.appId)});
 let jwt;try{jwt=unsigned+'.'+sign('RSA-SHA256',Buffer.from(unsigned),createPrivateKey(privateKey)).toString('base64url');}catch{throw Error('Invalid App private key');}
 const app=await request('/app',jwt);
 if(app.id!==PRODUCTION_GATE.appId)throw Error('Unexpected App identity');
 const installation=await request(root+'/installation',jwt);
 if(!positive(installation.id)||installation.app_id!==PRODUCTION_GATE.appId||installation.repository_selection!=='selected'||installation.suspended_at)throw Error('Invalid production installation');
 const issued=await request('/app/installations/'+installation.id+'/access_tokens',jwt,'POST',{repository_ids:[repositoryId],permissions});
 if(typeof issued.token!=='string'||!issued.token||!issued.permissions||Object.entries(permissions).some(([k,v])=>issued.permissions[k]!==v)||Object.keys(issued.permissions).some(k=>!(k in permissions)))throw Error('Unexpected installation token permissions');
 const token=issued.token;
 const expires=Date.parse(issued.expires_at);
 if(!Number.isFinite(expires)||expires<=now()+60000)throw Error('Installation token expired or invalid');
 const scoped=async(path,method='GET',body)=>{
  if(now()>=expires-30000)throw Error('Installation token requires renewal');
  return request(root+path,token,method,body);
 };
 const actual=await scoped('');
 if(actual.id!==repositoryId||actual.full_name!==PRODUCTION_GATE.repository||actual.default_branch!=='main')throw Error('Unexpected production repository');
 const own=c=>positive(c?.id)&&c.name===PRODUCTION_GATE.context&&c.app?.id===PRODUCTION_GATE.appId&&sha(c.head_sha);
 const safePayload=b=>b&&b.status==='completed'&&['success','failure'].includes(b.conclusion)&&typeof b.output?.title==='string'&&typeof b.output?.summary==='string';
 return Object.freeze({
  get:async path=>{if(typeof path!=='string'||!allowedRead.test(path))throw Error('Read endpoint not allowed');return scoped(path);},
  createCheck:async body=>{
   if(!safePayload(body)||body.name!==PRODUCTION_GATE.context||!sha(body.head_sha))throw Error('Check payload not allowed');
   const {name,head_sha,status,conclusion,output:{title,summary}}=body;
   const c=await scoped('/check-runs','POST',{name,head_sha,status,conclusion,output:{title,summary}});
   if(!own(c)||c.head_sha!==head_sha||c.conclusion!==conclusion||c.status!==status)throw Error('Check identity mismatch');
   return c;
  },
  updateCheck:async(id,body)=>{
   if(!positive(id)||!safePayload(body))throw Error('Check update not allowed');
   const before=await scoped('/check-runs/'+id);
   if(!own(before)||before.id!==id)throw Error('Cannot update foreign check');
   const {status,conclusion,output:{title,summary}}=body;
   const c=await scoped('/check-runs/'+id,'PATCH',{status,conclusion,output:{title,summary}});
   if(!own(c)||c.id!==id||c.head_sha!==before.head_sha||c.conclusion!==conclusion||c.status!==status)throw Error('Updated check identity mismatch');
   return c;
  }
 });
}
