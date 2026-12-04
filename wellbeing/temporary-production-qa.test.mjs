import test from 'node:test';
import assert from 'node:assert/strict';
import {hash,member,qaSessionHash,QA_SESSION_PREFIX} from '../functions/api/member/_auth.js';
import {qaDigestInput,qaExpiry,redeemQaSession,isReservedQaId} from '../functions/_lib/wellbeing-production-qa-session.js';
import {readFile} from 'node:fs/promises';
const pepper='p'.repeat(48),credential='a'.repeat(64),now=Date.now();
const id='wellbeing-prod-qa-12345-1-'+(now+120000)+'-'+'b'.repeat(24)+'-plus';
const makeUser=async()=>({id,email_normalized:id+'@example.invalid',email_verified_at:new Date(now).toISOString(),disabled_at:null,password_salt:'qa-once-v1',password_hash:await hash(qaDigestInput(id,credential))});
function dbFor(user){
 const sessions=new Map();
 return {sessions,prepare(sql){return {bind(...args){return {sql,args,async first(){
  if(!sql.startsWith('SELECT m.id'))throw Error('unexpected query');
  return sessions.has(args[0])&&sessions.get(args[0]).expires>args[1]?user:null;
 }}}}},async batch(stmts){
  const [update,insert]=stmts;const [claim,replacement,uid,email,old]=update.args;
  const won=user.id===uid&&user.email_normalized===email&&user.password_salt==='qa-once-v1'&&user.password_hash===old&&!user.disabled_at;
  if(won){user.password_salt=claim;user.password_hash=replacement;}
  const [digest,expires,insertId,insertEmail,insertClaim,insertHash]=insert.args;
  const inserted=user.id===insertId&&user.email_normalized===insertEmail&&user.password_salt===insertClaim&&user.password_hash===insertHash&&!user.disabled_at;
  if(inserted)sessions.set(digest,{expires});
  return [{meta:{changes:Number(won)}},{meta:{changes:Number(inserted)}}];
 }};
}
test('only exact reserved verified unexpired fixtures qualify; ordinary identity and expired/malformed credentials fail',async()=>{
 const user=await makeUser();assert.ok(qaExpiry(user,now));
 for(const bad of [{...user,id:'ordinary-user'},{...user,email_normalized:'other@example.invalid'},{...user,disabled_at:'2026-01-01'},{...user,email_verified_at:null},{...user,password_salt:'qa-consumed:'+'a'.repeat(64)}])assert.equal(qaExpiry(bad,now),null);
 assert.equal(qaExpiry(user,now+120001),null);
 assert.equal(qaExpiry(user,now-31*60000),null);
 assert.equal(isReservedQaId('ordinary-user'),false);
 const DB=dbFor(user);
 for(const password of ['b'.repeat(64),'short'])assert.equal((await redeemQaSession({env:{DB,MEMBER_AUTH_PEPPER:pepper},user,password,now})).status,401);
 assert.equal(DB.sessions.size,0);
});
test('atomic one-use redemption, hard expiry, scoped hash, replay and concurrent loser',async()=>{
 const user=await makeUser(),DB=dbFor(user),env={DB,MEMBER_AUTH_PEPPER:pepper};
 const results=await Promise.all([redeemQaSession({env,user:{...user},password:credential,now}),redeemQaSession({env,user:{...user},password:credential,now})]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,401]);assert.equal(DB.sessions.size,1);
 const success=results.find(r=>r.status===200);const cookie=success.headers.get('set-cookie');
 assert.match(cookie,/Max-Age=120$/);const token=cookie.split(';')[0].split('=')[1];assert.ok(token.startsWith(QA_SESSION_PREFIX));
 assert.equal(DB.sessions.has(await hash(token+pepper)),false);
 assert.equal(DB.sessions.has(await qaSessionHash(token,pepper)),true);
 assert.equal((await redeemQaSession({env,user,password:credential,now})).status,401);
 const req=(url,method='GET')=>new Request(url,{method,headers:{cookie:'kindelora_session='+token}});
 assert.equal((await member(req('https://kindelora.pages.dev/api/wellbeing/audio?id=breathe-01'),env)).id,id);
 assert.equal((await member(req('https://kindelora.pages.dev/api/member/entitlement'),env)).id,id);
 for(const [url,method] of [['https://kindelora.pages.dev/api/plus/checkout','POST'],['https://kindelora.pages.dev/api/member/me','GET'],['https://kindelora.pages.dev/api/member/preferences','PUT'],['https://kindelora.pages.dev/api/wellbeing/audio','POST'],['https://preview.kindelora.pages.dev/api/wellbeing/audio','GET']])assert.equal(await member(req(url,method),env),null);
 DB.sessions.clear();assert.equal(await member(req('https://kindelora.pages.dev/api/member/entitlement'),env),null);
});
test('ordinary authenticated member path remains identical',async()=>{
 const real={id:'ordinary-member',email_normalized:'normal@example.invalid',email_verified_at:new Date(now).toISOString()},DB=dbFor(real);
 const token='c'.repeat(64);DB.sessions.set(await hash(token+pepper),{expires:new Date(now+60000).toISOString()});
 assert.deepEqual(await member(new Request('https://kindelora.pages.dev/api/member/preferences',{headers:{cookie:'kindelora_session='+token}}),{DB,MEMBER_AUTH_PEPPER:pepper}),real);
});
test('commercial subscriber reporting excludes the reserved QA namespace and MRR uses paid provider contracts',async()=>{
 const counts=await readFile(new URL('../functions/api/member/executive-member-count.js',import.meta.url),'utf8');
 const mrr=await readFile(new URL('../functions/_lib/finance-contracted-mrr.js',import.meta.url),'utf8');
 assert.ok(counts.includes("WHERE m.id NOT GLOB 'wellbeing-prod-qa-*'"));
 assert.ok(mrr.includes("JOIN plus_payfast_recurring_links")&&mrr.includes("o.status='paid'")&&mrr.includes("provider_subscription_token IS NOT NULL"));
});
