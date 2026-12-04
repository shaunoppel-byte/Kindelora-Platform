// R2 Worker and S3 metadata spellings; never accept missing or conflicting approvals.
export function approvedAudioMetadata(o){
 const m=o?.customMetadata;
 if(!m||typeof m!=='object'||o?.httpMetadata?.contentType!=='audio/mpeg')return false;
 const a=Object.keys(m).filter(k=>k.toLowerCase()==='approved');
 const r=Object.keys(m).filter(k=>k.toLowerCase()==='commercialrightsverified');
 return a.length>0&&r.length>0&&[...a,...r].every(k=>m[k]==='true');
}
