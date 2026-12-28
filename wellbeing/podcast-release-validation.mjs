// Offline publication validation. No storage writes or inference calls.
export function validatePodcastRelease(record){
 const errors=[];
 if(!record||typeof record!=='object')return ['record required'];
 if(typeof record.id!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.id)||record.id.length>80)errors.push('invalid id');
 if(typeof record.title!=='string'||!record.title.trim()||record.title.length>160)errors.push('invalid title');
 if(!['guest','plus'].includes(record.access))errors.push('invalid access');
 if(typeof record.voice!=='string'||!record.voice.trim())errors.push('voice required');
 if(typeof record.sha256!=='string'||!/^[a-f0-9]{64}$/.test(record.sha256))errors.push('invalid digest');
 if(!Number.isSafeInteger(record.bytes)||record.bytes<1||record.bytes>8000000)errors.push('invalid size');
 if(!Number.isFinite(record.durationSeconds)||record.durationSeconds<=0||record.durationSeconds>1800)errors.push('invalid duration');
 for(const field of ['rightsVerified','audioQaPassed','releaseApproved','zeroCostVerified'])if(record[field]!==true)errors.push(field+' required');
 for(const field of ['rightsEvidence','qaEvidence','approvalEvidence','capacityEvidence'])if(typeof record[field]!=='string'||!record[field].trim())errors.push(field+' required');
 if(typeof record.transcript!=='string'||!record.transcript.trim())errors.push('transcript required');
 if(record.syntheticVoice!==true&&record.syntheticVoice!==false)errors.push('voice disclosure required');
 return errors;
}
