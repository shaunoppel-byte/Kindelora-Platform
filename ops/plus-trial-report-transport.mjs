// Staged transport contract only; no HTTP route, secret provisioning, persistence
// or billing permissions. HMAC authenticates the configured sender, NOT PayFast.
const enc=new TextEncoder();
const MAX_AGE=300000,MAX_BYTES=1024*1024;
const flags={providerAuthenticated:false,coverageVerified:false,timezoneVerified:false,verified:false,grantEntitlement:false};
const fail=reason=>({transportAuthenticated:false,reason,...flags});
const ishex=(s,n)=>typeof s==='string'&&s.length===n&&/^[a-f0-9]+$/.test(s);
const int=n=>Number.isSafeInteger(n)&&n>=0;
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g),v=>parseInt(v,16));
const keys=['version','source','issuedMs','nonce','reportSha256','reportBytes'];
function valid(m){
 return !!m&&typeof m==='object'&&!Array.isArray(m)&&Object.keys(m).length===keys.length&&keys.every(k=>Object.hasOwn(m,k))&&m.version===1&&m.source==='KIN-company-report-intake'&&int(m.issuedMs)&&ishex(m.nonce,32)&&ishex(m.reportSha256,64)&&int(m.reportBytes)&&m.reportBytes>0&&m.reportBytes<=MAX_BYTES;
}
function canonical(m){return enc.encode(JSON.stringify(keys.map(k=>m[k])));}
async function key(secret,usage){
 if(!(secret instanceof Uint8Array)||secret.length!==32)throw Error('invalid key');
 return crypto.subtle.importKey('raw',secret,{name:'HMAC',hash:'SHA-256'},false,[usage]);
}
export async function makeReportTransportEnvelope({report,secret,issuedMs,nonce}={}){
 if(!(report instanceof Uint8Array)||report.length<1||report.length>MAX_BYTES)throw Error('invalid report');
 const manifest={version:1,source:'KIN-company-report-intake',issuedMs,nonce,reportSha256:hex(await crypto.subtle.digest('SHA-256',report)),reportBytes:report.length};
 if(!valid(manifest))throw Error('invalid manifest');
 return {manifest,signature:hex(await crypto.subtle.sign('HMAC',await key(secret,'sign'),canonical(manifest)))};
}
export async function inspectReportTransportEnvelope({envelope,report,secret,nowMs,consumeNonce}={}){
 try{
  if(!envelope||Object.keys(envelope).length!==2||!Object.hasOwn(envelope,'manifest')||!Object.hasOwn(envelope,'signature')||!valid(envelope.manifest)||!ishex(envelope.signature,64)||!(report instanceof Uint8Array)||report.length!==envelope.manifest.reportBytes||!int(nowMs)||typeof consumeNonce!=='function')return fail('invalid_envelope');
  const m=envelope.manifest;
  if(m.issuedMs>nowMs||nowMs-m.issuedMs>MAX_AGE)return fail('stale_envelope');
  if(!await crypto.subtle.verify('HMAC',await key(secret,'verify'),unhex(envelope.signature),canonical(m)))return fail('signature_mismatch');
  if(hex(await crypto.subtle.digest('SHA-256',report))!==m.reportSha256)return fail('report_digest_mismatch');
  // Caller must provide an atomic durable one-time consume operation.
  // Never substitute an in-memory replay cache in a deployed adapter.
  if(await consumeNonce(m.nonce,m.issuedMs)!==true)return fail('nonce_unavailable_or_replayed');
  return {transportAuthenticated:true,reason:'transport_only',...flags};
 }catch{return fail('transport_unavailable');}
}
