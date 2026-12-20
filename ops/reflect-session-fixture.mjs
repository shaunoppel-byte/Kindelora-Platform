// Offline fixtures only. No remote bindings, exported passwords or stored sessions.
import {randomBytes,createHmac,pbkdf2Sync} from 'node:crypto';
import assert from 'node:assert/strict';
import {onRequestPost as login} from '../functions/api/member/login.js';
import {onRequestPost as logout} from '../functions/api/member/logout.js';

export const memberSchema=`CREATE TABLE members(id TEXT PRIMARY KEY NOT NULL,email_normalized TEXT NOT NULL UNIQUE,
 password_salt TEXT NOT NULL,password_hash TEXT NOT NULL,email_verified_at TEXT,disabled_at TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE member_sessions(token_hash TEXT PRIMARY KEY,member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 expires_at TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE member_login_limits(key_hash TEXT PRIMARY KEY,failures INTEGER NOT NULL,locked_until TEXT);`;

export async function fixtureMember(env,id){
 assert.match(id,/^local-[a-z-]+$|^offline-[a-z-]+$/);
 const email=id+'@example.invalid',password=randomBytes(32).toString('hex');
 const salt='v2:'+randomBytes(32).toString('hex');
 // Use the current credential format independently of the Pages implementation.
 const input=createHmac('sha256',env.MEMBER_AUTH_PEPPER).update(password).digest();
 const digest=pbkdf2Sync(input,salt,100000,32,'sha256').toString('hex');
 const result=await env.DB.prepare('INSERT INTO members(id,email_normalized,password_salt,password_hash,email_verified_at) VALUES(?,?,?,?,?)')
  .bind(id,email,salt,digest,new Date().toISOString()).run();
 assert.equal(result.meta.changes,1);
 return {email,password};
}

export async function memberSession(env,origin,account){
 const post=(name,handler,headers,body)=>handler({env,request:new Request(origin+'/api/member/'+name,{
  method:'POST',headers:{origin,'content-type':'application/json',...headers},body
 })});
 const response=await post('login',login,{},JSON.stringify(account));
 assert.equal(response.status,200);
 assert.equal((await response.json()).authenticated,true);
 const header=response.headers.get('set-cookie')||'';
 assert.ok(/^kindelora_session=[a-f0-9]{64}; Path=\/api; Secure; HttpOnly; SameSite=Strict; Max-Age=604800$/.test(header));
 const cookie=header.split(';')[0];
 return {cookie,async close(){
  const end=await post('logout',logout,{cookie});
  assert.equal(end.status,200);
  assert.ok(end.headers.get('set-cookie')?.includes('Max-Age=0'));
 }};
}
