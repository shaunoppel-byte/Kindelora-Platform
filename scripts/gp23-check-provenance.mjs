// Verify required baseline check identities against authoritative raw GitHub data. Not full CI coverage or merge authority; inputs must be fetched from GitHub by a trusted caller.
export function verifyBaselineProvenance({head,base,checks,runs,workflowBlobs}={}){
 const failures=[];
 const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
 const policy=[
 ["validate",406695771,".github/workflows/static-qa.yml"],
 ["secure-login",425690729,".github/workflows/p0-secure-login-contract.yml"],
 ["server-validation",425849282,".github/workflows/payfast-itn-server-validation.yml"],
 ["zero-cost-guard",409637700,".github/workflows/zero-cost-guard.yml"]];
 if(!sha(head)||!sha(base)||head===base||!Array.isArray(checks)||!Array.isArray(runs)||!Array.isArray(workflowBlobs))return {verified:false,failures:["missing provenance inputs"]};
 for(const [name,id,path] of policy){
  const c=checks.filter(x=>x?.name===name);
  if(c.length!==1||c[0].app?.id!==15368||c[0].head_sha!==head||c[0].status!=="completed"||c[0].conclusion!=="success"||!Number.isSafeInteger(c[0].check_suite?.id)){failures.push(name+": invalid or ambiguous check");continue;}
  const r=runs.filter(x=>x?.check_suite_id===c[0].check_suite.id);
  if(r.length!==1||r[0].workflow_id!==id||r[0].path!==path||r[0].event!=="pull_request"||r[0].head_sha!==head||r[0].status!=="completed"||r[0].conclusion!=="success"){failures.push(name+": workflow provenance mismatch");continue;}
  const f=workflowBlobs.filter(x=>x?.path===path);
  if(f.length!==1||f[0].base!==base||f[0].head!==head||!sha(f[0].baseBlob)||f[0].baseBlob!==f[0].headBlob)failures.push(name+": unverified or changed workflow source");
 }
 return {verified:failures.length===0,failures};
}
