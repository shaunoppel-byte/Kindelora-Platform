// Offline-only additive release plan. No upload, activation or production writes.
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {validSessionId,MAX_SESSIONS,categoryOf} from './catalogue-policy.mjs';
import {targets} from './content-readiness.mjs';
import {auditUploadPlan} from './audit-upload-plan.mjs';
import {validateCandidate,verifyAudio} from './prepare-release.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function checked(c){
 if(c?.approved!==true||!Array.isArray(c.sessions)||!c.sessions.length||c.sessions.length>MAX_SESSIONS)throw Error('Invalid approved catalogue');
 const seen=new Set();
 for(const s of c.sessions){
  if(!validSessionId(s?.id)||seen.has(s.id)||s.approved!==true||typeof s.title!=='string'||!s.title.trim()||s.title.length>120||!Number.isInteger(s.duration)||s.duration<1||s.duration>3600)throw Error('Invalid or duplicate catalogue entry');
  seen.add(s.id);
 }
 return seen;
}
export function mergeAdditive(baseline,batch){
 const existing=checked(baseline);checked(batch);
 for(const s of batch.sessions)if(existing.has(s.id))throw Error('Existing session cannot be replaced: '+s.id);
 if(baseline.sessions.length+batch.sessions.length>MAX_SESSIONS)throw Error('Catalogue capacity exceeded');
 const catalogue={...baseline,sessions:[...baseline.sessions,...batch.sessions]};
 const counts=Object.fromEntries(Object.entries(targets).map(([category,target])=>[category,{target,before:0,added:0,after:0,remaining:target}]));
 for(const [entries,key] of [[baseline.sessions,'before'],[batch.sessions,'added'],[catalogue.sessions,'after']]){
  for(const s of entries)counts[categoryOf(s.id)][key]++;
 }
 for(const v of Object.values(counts))v.remaining=Math.max(0,v.target-v.after);
 return {catalogue,counts,targetTotal:Object.values(targets).reduce((a,b)=>a+b,0),remaining:Object.values(counts).reduce((a,v)=>a+v.remaining,0)};
}
export async function planAdditive(baselinePath,batchRoot,output,{probe=verifyAudio}={}){
 const baselineBytes=await readFile(baselinePath);
 const baseline=JSON.parse(baselineBytes);
 await auditUploadPlan(batchRoot);
 const batch=JSON.parse(await readFile(join(batchRoot,'catalogue.json'),'utf8'));
 const evidence=JSON.parse(await readFile(join(batchRoot,'evidence.json'),'utf8'));
 if(!Array.isArray(evidence)||evidence.length!==batch.sessions.length||new Set(evidence.map(e=>e.id)).size!==evidence.length)throw Error('Incomplete or duplicate acceptance evidence');
 const merged=mergeAdditive(baseline,batch);
 const sourcePlan=JSON.parse(await readFile(join(batchRoot,'upload-plan.json'),'utf8'));
 for(const item of batch.sessions){
  const entry=evidence.find(e=>e.id===item.id);
  if(!entry)throw Error('Missing acceptance evidence');
  const audioPath=join(batchRoot,'audio',item.id+'.mp3');
  const session=validateCandidate(entry,await readFile(audioPath));
  probe(audioPath,entry.duration);
  const stored=JSON.parse(await readFile(join(batchRoot,'sessions',item.id+'.json'),'utf8'));
  if(!isDeepStrictEqual(stored,session)||session.title!==item.title||session.duration!==item.duration)throw Error('Accepted session differs from package');
 }
 const catalogueBytes=JSON.stringify(merged.catalogue);
 const objects=sourcePlan.slice(0,-1);
 const result={mode:'offline-plan-only',deploymentVerified:false,baselineSha256:hash(baselineBytes),baselineCount:baseline.sessions.length,addedCount:batch.sessions.length,proposedCount:merged.catalogue.sessions.length,targetTotal:merged.targetTotal,remaining:merged.remaining,categories:merged.counts,objects,publication:{key:'approved/catalogue.json',requiredBaselineSha256:hash(baselineBytes),proposedSha256:hash(catalogueBytes),requiresConditionalWrite:true,catalogue:merged.catalogue}};
 await writeFile(output,JSON.stringify(result,null,2),{flag:'wx'});
 return {baselineCount:result.baselineCount,addedCount:result.addedCount,proposedCount:result.proposedCount,remaining:result.remaining,deploymentVerified:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv.length!==5)throw Error('Usage: node wellbeing/plan-additive-release.mjs PRIVATE_BASELINE.json AUDITED_BATCH PRIVATE_PLAN.json');
 console.log(JSON.stringify(await planAdditive(process.argv[2],process.argv[3],process.argv[4])));
}
