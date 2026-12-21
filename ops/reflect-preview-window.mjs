// Offline only. Emit ordered, parameterized D1 batches, never execute them.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {bundle} from './reflect-preview-batch.mjs';

const statement=(sql,...params)=>({sql,params});
const match='singleton=1 AND origin=? AND issued_ms=? AND expires_ms=?';
const guard='reflect_preview_window_check';
const requireRow=(condition,...args)=>statement(
 'INSERT INTO '+guard+' SELECT CASE WHEN '+condition+' THEN 1 ELSE 0 END',...args);
const empty=['member_sessions','member_login_limits','reflect_preview_permit','reflect_preview_accounts',
 'reflect_vaults','reflect_entries','plus_complimentary_grants','plus_trial_reservations',
 'plus_complimentary_trials','plus_customers','plus_orders','plus_subscriptions'];

export function windowBatches({origin,memberIds,issued,expires}){
 if(typeof origin!=='string'||!/^https:\/\/[0-9a-f]{8}\.kindelora\.pages\.dev$/.test(origin)||
    !Array.isArray(memberIds)||memberIds.length!==2||new Set(memberIds).size!==2||
    !memberIds.every(id=>typeof id==='string'&&/^preview-[a-z0-9-]{8,48}$/.test(id))||
    !Number.isSafeInteger(issued)||issued<=0||!Number.isSafeInteger(expires)||
    expires-issued<60000||expires-issued>900000)throw Error('Invalid preview window');
 const key=[origin,issued,expires];
 const start=statement('CREATE TABLE '+guard+' (ok INTEGER NOT NULL CHECK(ok=1))');
 const finish=statement('DROP TABLE '+guard);
 const open=[
  start,
  requireRow([
   'unixepoch()*1000 BETWEEN ? AND ?',
   '(SELECT count(*) FROM members)=2',
   "(SELECT count(*) FROM members WHERE id IN (?,?) AND email_normalized=id||'@example.invalid' AND disabled_at IS NULL AND email_verified_at IS NOT NULL)=2",
   ...empty.map(table=>'NOT EXISTS (SELECT 1 FROM '+table+')')
  ].join(' AND '),issued,issued+30000,...memberIds),
  statement('INSERT INTO reflect_preview_permit(singleton,origin,issued_ms,expires_ms) VALUES(1,?,?,?)',...key),
  ...memberIds.map(id=>statement('INSERT INTO reflect_preview_accounts(member_id,origin,issued_ms,expires_ms) VALUES(?,?,?,?)',id,...key)),
  requireRow('(SELECT count(*) FROM reflect_preview_accounts WHERE origin=? AND issued_ms=? AND expires_ms=?)=2',...key),
  finish
 ];
 // Never let an old withdrawal delete sessions in a replacement window.
 // A partially withdrawn roster must still be revocable.
 const close=[
  statement("UPDATE members SET disabled_at=CURRENT_TIMESTAMP WHERE id IN (?,?) AND email_normalized=id||'@example.invalid' AND disabled_at IS NULL AND EXISTS (SELECT 1 FROM reflect_preview_permit WHERE "+match+')',...memberIds,...key),
  statement('DELETE FROM member_sessions WHERE member_id IN (?,?) AND EXISTS (SELECT 1 FROM reflect_preview_permit WHERE '+match+') AND EXISTS (SELECT 1 FROM members WHERE id=member_sessions.member_id AND email_normalized=id||\'@example.invalid\')',...memberIds,...key),
  statement('DELETE FROM reflect_preview_permit WHERE '+match,...key)
 ];
 return {open,close};
}

export async function prepareWindow(evidence){
 const {database,expectedDatabaseDigest,statements}=await bundle(evidence);
 const {commit,approvedCommit}=evidence;
 if(statements.length||typeof commit!=='string'||!/^([a-f0-9]{40})$/.test(commit)||commit!==approvedCommit)
  throw Error('Check revision and schema');
 return {database,expectedDatabaseDigest,commit,...windowBatches(evidence)};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const raw=readFileSync(0,'utf8');
  if(raw.length>131072)throw Error();
  console.log(JSON.stringify(await prepareWindow(JSON.parse(raw))));
 }catch{
  console.error('Stop. Check isolation, schema, approved revision, synthetic pair and window.');
  process.exitCode=1;
 }
}
