import {acceptanceComplete} from './recording-acceptance.mjs';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {validSessionId,categoryOf} from './catalogue-policy.mjs';
export const targets=Object.freeze({breathe:10,sleep:10,reset:10,meditate:10,soundscapes:15,'daily-calm':5});
export function readiness(entries){
 if(!Array.isArray(entries))throw Error('Invalid register');
 const counts=Object.fromEntries(Object.entries(targets).map(([k,target])=>[k,{target,registered:0,evidenceComplete:0}]));
 const seen=new Set(),outstanding=[];
 for(const e of entries){
  if(!validSessionId(e?.id)||seen.has(e.id))throw Error('Invalid or duplicate session');
  seen.add(e.id);
  const c=counts[categoryOf(e.id)];if(!c)throw Error('Unknown category');
  c.registered++;
  const missing=[];
  for(const k of ['source','creator','rightsEvidence','reviewer'])if(typeof e[k]!=='string'||!e[k].trim())missing.push(k);
  if(!/^[a-f0-9]{64}$/.test(e.sha256||''))missing.push('sha256');
  if(e.commercialRightsVerified!==true)missing.push('commercialRightsVerified');
  if(e.approved!==true)missing.push('approved');
  if(!acceptanceComplete(e))missing.push(e.acceptanceMethod==='established-source'?'sourceAcceptance':e.acceptanceMethod==='founder-technical'?'technicalAcceptance':'listeningScore');
  if(missing.length)outstanding.push({id:e.id,missing});else c.evidenceComplete++;
 }
 return {categories:counts,outstanding,fullCoverage:Object.values(counts).every(c=>c.evidenceComplete>=c.target),deploymentVerified:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(readiness(JSON.parse(await readFile(process.argv[2],'utf8'))),null,2));
