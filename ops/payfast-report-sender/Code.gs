// Optional separate Apps Script project: synthetic connectivity probe only.
// No mailbox permission or customer data. Never print keys, manifests or response body.
function kinHex(bytes){return bytes.map(b=>(b&255).toString(16).padStart(2,'0')).join('');}
function kinSignedProbeRequest(secretHex,issuedMs,nonce){
 if(typeof secretHex!=='string'||!/^[a-f0-9]{64}$/.test(secretHex)||!Number.isSafeInteger(issuedMs)||issuedMs<0||typeof nonce!=='string'||!/^[a-f0-9]{32}$/.test(nonce))throw Error('configuration');
 const secret=secretHex.match(/../g).map(s=>{const n=parseInt(s,16);return n>127?n-256:n;});
 // Header-only synthetic report; no records or live payment identifiers.
 const payload=Utilities.newBlob('Date,Type,Sign,Currency,Gross,M Payment ID,PF Payment ID\n').getBytes();
 const manifest={version:1,source:'KIN-company-report-intake',issuedMs,nonce,reportSha256:kinHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,payload)),reportBytes:payload.length};
 const canonical=Utilities.newBlob(JSON.stringify([manifest.version,manifest.source,manifest.issuedMs,manifest.nonce,manifest.reportSha256,manifest.reportBytes])).getBytes();
 const signature=kinHex(Utilities.computeHmacSha256Signature(canonical,secret));
 return {method:'post',contentType:'text/csv',payload,headers:{'x-kin-report-manifest':JSON.stringify(manifest),'x-kin-report-signature':signature},followRedirects:false,validateHttpsCertificates:true,muteHttpExceptions:true};
}
function runKinSyntheticReportProbe(){
 const result={ok:false,reason:'probe_disabled',syntheticOnly:true,providerAuthenticated:false,coverageVerified:false,verified:false,grantEntitlement:false};
 try{
  const p=PropertiesService.getScriptProperties();
  if(p.getProperty('KIN_REPORT_PROBE_ENABLED')!=='true')return result;
  const key=p.getProperty('KINDELORA_REPORT_INTAKE_HMAC_HEX');
  const nonce=Utilities.getUuid().replace(/-/g,'').toLowerCase();
  const options=kinSignedProbeRequest(key,Date.now(),nonce);
  const response=UrlFetchApp.fetch('https://kindelora.pages.dev/api/payfast/trial-report-intake',options);
  if(response.getResponseCode()!==200){result.reason='endpoint_not_ready';return result;}
  const raw=response.getContentText();if(raw.length>1024){result.reason='response_invalid';return result;}
  const r=JSON.parse(raw);
  if(r.accepted!==true||typeof r.duplicate!=='boolean'||r.providerAuthenticated!==false||r.coverageVerified!==false||r.timezoneVerified!==false||r.verified!==false||r.grantEntitlement!==false){result.reason='response_invalid';return result;}
  result.ok=true;result.reason='synthetic_transport_accepted';result.duplicate=r.duplicate;return result;
 }catch{result.reason='probe_unavailable';return result;}
}
function logKinSyntheticReportProbe(){console.log(JSON.stringify(runKinSyntheticReportProbe()));}
