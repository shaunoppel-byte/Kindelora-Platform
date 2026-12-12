import {createPublicKey, verify} from 'node:crypto';
import {PRODUCTION_GATE} from './gp23-trusted-check-publisher.mjs';

const purpose='oppel-gp23-release-attestation-v1';
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const reject=()=>{throw Error('Independent release attestation invalid, stale or unavailable');};
const maxAge=15*60*1000;
const maxBytes=512*1024;
const prefix=Buffer.from(purpose+'\n','utf8');
// trustedPublicKey and loadEnvelope MUST come from owner-controlled host configuration,
// not the candidate repository or a caller-controlled request. This verifies authorship
// and freshness, not the truth of the signer's review or inventory.
export function createSignedAttestationReader({trustedPublicKey,loadEnvelope,now=()=>Date.now()}={}){
 if(typeof trustedPublicKey!=='string'||typeof loadEnvelope!=='function'||typeof now!=='function')reject();
 let key;try{key=createPublicKey(trustedPublicKey);}catch{reject();}
 if(key.asymmetricKeyType!=='ed25519')reject();
 return async function readAttestation(binding){
  if(!plain(binding)||binding.repository!==PRODUCTION_GATE.repository||!positive(binding.prNumber)||!sha(binding.head)||!sha(binding.base)||binding.head===binding.base)reject();
  let envelope;try{envelope=await loadEnvelope(Object.freeze({...binding}));}catch{reject();}
  if(!plain(envelope)||Object.keys(envelope).sort().join(',')!=='payload,signature'||typeof envelope.payload!=='string'||Buffer.byteLength(envelope.payload,'utf8')>maxBytes||typeof envelope.signature!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(envelope.signature))reject();
  const signature=Buffer.from(envelope.signature,'base64url');
  if(signature.length!==64||signature.toString('base64url')!==envelope.signature)reject();
  if(!verify(null,Buffer.concat([prefix,Buffer.from(envelope.payload,'utf8')]),key,signature))reject();
  let p;try{p=JSON.parse(envelope.payload);}catch{reject();}
  if(!plain(p)||Object.keys(p).sort().join(',')!=='evidence,expiresAt,issuedAt,purpose'||p.purpose!==purpose||!positive(p.issuedAt)||!positive(p.expiresAt)||p.expiresAt<=p.issuedAt||p.expiresAt-p.issuedAt>maxAge)reject();
  const clock=now();
  if(!positive(clock)||p.issuedAt>clock||clock>=p.expiresAt||clock-p.issuedAt>maxAge)reject();
  const e=p.evidence;
  if(!plain(e)||e.repository!==binding.repository||e.prNumber!==binding.prNumber||e.head!==binding.head||e.base!==binding.base||e.inventoryVerified!==true)reject();
  // No defaults, approval inference, or unsigned fallback. The collector must still
  // validate exact files, workflow registry, jobs, checks and review/approval fields.
  return e;
 };
}
