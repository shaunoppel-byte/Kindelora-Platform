// Readiness report for the exact six masters; acceptance is supplied separately and never inferred.
import {readFile,mkdir,writeFile,copyFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {finalDrafts} from './final-draft-register.mjs';
import {verifyAudio,validateCandidate,prepare} from './prepare-release.mjs';
import {auditUploadPlan} from './audit-upload-plan.mjs';
import {readiness} from './content-readiness.mjs';
import {pathToFileURL} from 'node:url';
export function applyEvidence(evidence){
 if(!Array.isArray(evidence))throw Error('Invalid acceptance register');
 const map=new Map();
 for(const e of evidence){
  const pin=finalDrafts.find(p=>p.id===e.id);
  if(!pin||map.has(e.id)||pin.sha256!==e.sha256)throw Error('Unexpected or stale acceptance evidence');
  // Never allow evidence to replace identity, audio, cue or creator metadata.
  const allowed=['id','sha256','approved','commercialRightsVerified','rightsEvidence','reviewer','acceptanceMethod','listeningScore','sourceAcceptance','technicalAcceptance'];
  if(Object.keys(e).some(k=>!allowed.includes(k)))throw Error('Unexpected acceptance field');
  map.set(e.id,e);
 }
 return finalDrafts.map(p=>({...p,...map.get(p.id)}));
}
export async function inspect(root,evidence=[]){
 const candidates=applyEvidence(evidence);
 for(const p of candidates){
  const file=join(root,p.id+'.mp3'),bytes=await readFile(file);
  if(createHash('sha256').update(bytes).digest('hex')!==p.sha256)throw Error('Exact master mismatch');
  verifyAudio(file,p.duration);
  console.log('PASS:',p.id,'exact private master full decode');
 }
 const report=readiness(candidates);
 return {scope:'initial six categories, Phase 1 + 2',exactMastersVerified:6,qualityAndRightsComplete:6-report.outstanding.length,remaining:report.outstanding,productionVerified:false};
}
export async function packageSix(root,evidence,work,output){
 const candidates=applyEvidence(evidence);
 for(const p of candidates)validateCandidate(p,await readFile(join(root,p.id+'.mp3')));
 await mkdir(work,{recursive:false,mode:0o700});
 for(const p of candidates)await copyFile(join(root,p.id+'.mp3'),join(work,p.id+'.mp3'));
 await writeFile(join(work,'release.json'),JSON.stringify(candidates,null,2),{mode:0o600});
 await prepare(work,output);
 return auditUploadPlan(output);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const root=process.env.WELLBEING_EXACT_DRAFT_ROOT;
 if(!root)throw Error('Private draft root required');
 console.log(JSON.stringify(await inspect(root),null,2));
}
