import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('./payfast-report-mailbox/Code.gs',import.meta.url),'utf8');
const manifest=JSON.parse(readFileSync(new URL('./payfast-report-mailbox/appsscript.json',import.meta.url),'utf8'));
const csv=(size=20)=>({filename:'private.csv',body:{size,attachmentId:'private-id'}});
function run({owner='oppelenterprises@gmail.com',messages=[{id:'secret'}],payload={parts:[csv()]},nextPageToken,fail=false}={}){
 let lists=0,gets=0;const logs=[];
 const context=vm.createContext({Gmail:{Users:{getProfile:()=>({emailAddress:owner}),Messages:{list:(_u,o)=>{lists++;assert.equal(o.maxResults,25);assert.equal(o.includeSpamTrash,false);return {messages,nextPageToken};},get:()=>{gets++;if(fail)throw Error('private');return {payload};}}}},console:{log:s=>logs.push(s)}});
 vm.runInContext(code,context);const result=JSON.parse(JSON.stringify(vm.runInContext('scanPayFastReports()',context)));return {result,lists,gets,logs};
}
test('only readonly Gmail scope; no network or modification methods',()=>{assert.deepEqual(manifest.oauthScopes,['https://www.googleapis.com/auth/gmail.readonly']);assert.doesNotMatch(code,/UrlFetchApp|Attachments\.get|Messages\.(modify|send|trash|delete)/);});
test('correct mailbox discovers candidates, never authenticates reports or releases entitlement',()=>{const {result}=run();assert.equal(result.ok,true);assert.equal(result.csvCandidates,1);for(const key of ['verified','providerAuthenticated','coverageVerified','grantEntitlement'])assert.equal(result[key],false);assert.doesNotMatch(JSON.stringify(result),/private|secret/);});
test('wrong mailbox refuses before list and no report is normal',()=>{const a=run({owner:'different@example.invalid'});assert.equal(a.lists,0);assert.equal(a.result.reason,'wrong_mailbox');const b=run({messages:[]});assert.equal(b.result.csvCandidates,0);assert.equal(b.result.ok,true);});
test('pagination, MIME, byte limits and errors never claim coverage',()=>{assert.equal(run({nextPageToken:'private'}).result.reason,'message_limit');assert.equal(run({payload:{parts:Array.from({length:101},()=>csv())}}).result.reason,'mime_limit');assert.equal(run({payload:{parts:[csv(1048577)]}}).result.oversized,1);assert.equal(run({payload:{parts:Array.from({length:5},()=>csv(1048576))}}).result.reason,'attachment_limit');assert.equal(run({fail:true}).result.ok,false);});
