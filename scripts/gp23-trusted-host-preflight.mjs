import {connectProductionApp} from './gp23-production-app-client.mjs';
import {createSignedAttestationReader} from './gp23-signed-attestation-reader.mjs';
import {collectAttestedRelease} from './gp23-attested-evidence-collector.mjs';
import {decideTrustedGate} from './gp23-trusted-gate-decision.mjs';
import {PRODUCTION_GATE} from './gp23-trusted-check-publisher.mjs';

const validId=n=>Number.isSafeInteger(n)&&n>0;
// Read-only operational preflight for an isolated, reviewed owner-controlled host.
// Config and loader must never originate in candidate code or a request payload.
// It deliberately cannot publish a check or merge. Expiry is not a GitHub lease.
export async function inspectTrustedHost({prNumber,privateKey,trustedPublicKey,loadEnvelope,now=()=>Date.now(),fetchImpl=fetch}={},deps={}){
 const fail=stage=>({ready:false,stage,published:false});
 if(!validId(prNumber))return fail('invalid-pr');
 const connect=deps.connect??connectProductionApp;
 const reader=deps.reader??createSignedAttestationReader;
 const collect=deps.collect??collectAttestedRelease;
 let readAttestation,client,first,second;
 try{readAttestation=reader({trustedPublicKey,loadEnvelope,now});}catch{return fail('attestation-config');}
 try{client=await connect({privateKey,now,fetchImpl});if(typeof client?.get!=='function')return fail('app-connectivity');}catch{return fail('app-connectivity');}
 const get=path=>client.get(path);
 try{
  first=await collect({get,readAttestation,prNumber});
  second=await collect({get,readAttestation,prNumber});
 }catch{return fail('evidence-collection');}
 const gate={...PRODUCTION_GATE,prNumber};
 try{
  const a=decideTrustedGate({...first,gate}),b=decideTrustedGate({...second,gate});
  const canonical=x=>Array.isArray(x)?x.map(canonical).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
  if(JSON.stringify(canonical(first))!==JSON.stringify(canonical(second)))return fail('evidence-drift');
  if(!a.eligible||!b.eligible)return fail('release-not-eligible');
  return {ready:true,stage:'read-only-preflight-passed',published:false,head:first.snapshot.head,base:first.snapshot.base};
 }catch{return fail('release-decision');}
}
