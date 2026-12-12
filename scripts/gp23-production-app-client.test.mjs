import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {connectProductionApp} from './gp23-production-app-client.mjs';
import {PRODUCTION_GATE as g} from './gp23-trusted-check-publisher.mjs';
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
const root='/repos/'+g.repository, head='a'.repeat(40), clock=Date.parse('2026-12-11T12:00:00Z');
const perms={checks:'write',contents:'read',actions:'read',pull_requests:'read',metadata:'read'};
const payload={name:g.context,head_sha:head,status:'completed',conclusion:'failure',output:{title:'Blocked',summary:'Synthetic fixture'}};
function harness(alter=()=>{}){
 const calls=[];let current=clock;
 const check={id:999,app:{id:g.appId},name:g.context,head_sha:head,status:'completed',conclusion:'failure'};
 const fake=async(url,o)=>{
  const path=new URL(url).pathname,body=o.body?JSON.parse(o.body):undefined;
  calls.push({path,method:o.method,body});
  let data;
  if(path==='/app')data={id:g.appId};
  else if(path===root+'/installation')data={id:123,app_id:g.appId,repository_selection:'selected',suspended_at:null};
  else if(path==='/app/installations/123/access_tokens')data={token:'synthetic-test-token',expires_at:new Date(clock+3600000).toISOString(),permissions:{...perms}};
  else if(path===root)data={id:1445369496,full_name:g.repository,default_branch:'main'};
  else if(path===root+'/check-runs'||path===root+'/check-runs/999')data={...check,app:{...check.app},...(body?.conclusion?{conclusion:body.conclusion}:{})};
  else data={fixture:true};
  alter(path,data,o);
  return {ok:true,status:200,json:async()=>data};
 };
 return {calls,args:{privateKey,fetchImpl:fake,now:()=>current},advance:()=>{current+=3600000;}};
}
test('uses pinned repository and narrowly scoped token',async()=>{const h=harness();const c=await connectProductionApp(h.args);await c.get('/branches/main');assert.deepEqual(h.calls[2].body,{repository_ids:[1445369496],permissions:perms});assert.equal(h.calls.at(-1).method,'GET');});
test('rejects wrong App',async()=>{const h=harness((p,d)=>{if(p==='/app')d.id=1;});await assert.rejects(connectProductionApp(h.args),/identity/);});
test('rejects all repositories installation',async()=>{const h=harness((p,d)=>{if(p.endsWith('/installation'))d.repository_selection='all';});await assert.rejects(connectProductionApp(h.args),/installation/);});
test('rejects unexpected token permission',async()=>{const h=harness((p,d)=>{if(p.endsWith('/access_tokens'))d.permissions.contents='write';});await assert.rejects(connectProductionApp(h.args),/permissions/);});
test('rejects wrong repository ID',async()=>{const h=harness((p,d)=>{if(p===root)d.id=1;});await assert.rejects(connectProductionApp(h.args),/repository/);});
test('no arbitrary reads or merge methods',async()=>{const h=harness(),c=await connectProductionApp(h.args);await assert.rejects(c.get('/pulls/1/merge'),/not allowed/);await assert.rejects(c.get('/../../user'),/not allowed/);assert.equal(c.merge,undefined);});
test('publishes pinned check only',async()=>{const h=harness(),c=await connectProductionApp(h.args);assert.equal((await c.createCheck(payload)).id,999);await assert.rejects(c.createCheck({...payload,name:'other'}),/not allowed/);});
test('rejects foreign check update',async()=>{const h=harness((p,d)=>{if(p.endsWith('/check-runs/999'))d.app.id=15368;});const c=await connectProductionApp(h.args);await assert.rejects(c.updateCheck(999,payload),/foreign/);assert.equal(h.calls.some(x=>x.method==='PATCH'),false);});
test('rejects expired token',async()=>{const h=harness(),c=await connectProductionApp(h.args);h.advance();await assert.rejects(c.get('/branches/main'),/renewal/);});
