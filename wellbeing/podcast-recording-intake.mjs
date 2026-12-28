// Pure validation; never grants access or publishes media.
export function recordingReady(record){
 if(!record||typeof record!=='object')return false;
 return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.id||'')&&record.id.length<=100&&record.key==='podcasts/reviewed/'+record.id+'.mp3'&&/^[a-f0-9]{64}$/.test(record.sha256||'')&&Number.isSafeInteger(record.bytes)&&record.bytes>0&&record.bytes<=20000000&&Number.isFinite(record.durationSeconds)&&record.durationSeconds>=30&&record.durationSeconds<=1200&&record.mime==='audio/mpeg'&&['dual-host','seren'].includes(record.format)&&record.originalSourceVerified===true&&record.commercialRightsVerified===true&&record.downloadRightsVerified===true&&record.audioQualityVerified===true&&record.transcriptVerified===true&&record.brandArtworkVerified===true&&record.qrVerified===true&&record.aiDisclosure===true&&record.releaseApproved===true&&typeof record.evidenceRef==='string'&&record.evidenceRef.trim().length>0;
}
