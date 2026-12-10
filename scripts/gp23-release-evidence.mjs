// GP-23 evidence evaluator prototype: pure, read-only. Inputs must be collected and authenticated separately; this is not a trusted server-side enforcement gate.
export function evaluateRelease(e){
 const failures=[];
 const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
 if(!e||typeof e!=="object")return {eligible:false,risk:"elevated",failures:["missing evidence"]};
 if(!sha(e.head)||!sha(e.base)||e.head!==e.observedHead||e.base!==e.observedBase||e.head===e.base)failures.push("revision mismatch");
 if(e.open!==true||e.draft!==false||e.mergeable!==true||e.upToDate!==true||e.rulesVerified!==true||e.noBypass!==true)failures.push("PR or rules not ready");
 if(e.inventoryComplete!==true||!Array.isArray(e.files)||!e.files.length)failures.push("incomplete diff");
 // Deliberately narrow bootstrap scope; all other paths remain elevated.
 const low=Array.isArray(e.files)&&e.files.length>0&&e.files.every(f=>typeof f==="string"&&/^docs\/public-copy\/[a-z0-9][a-z0-9_-]*\.md$/.test(f));
 const risk=low&&e.protectedContentUnchanged===true?"low":"elevated";
 if(risk==="elevated"&&!(e.founderApproval?.head===e.head&&e.founderApproval?.base===e.base&&e.founderApproval?.scopeVerified===true))failures.push("elevated scope requires exact-revision founder approval");
 if(e.review?.head!==e.head||e.review?.base!==e.base||e.review?.kind!=="automated"||e.review?.accepted!==true||e.review?.limitationsRecorded!==true||e.review?.rollbackVerified!==true)failures.push("review or rollback missing");
 if(e.ciInventoryComplete!==true||!Array.isArray(e.required)||!Array.isArray(e.checks))failures.push("CI inventory missing");
 else {
 const fixed=["validate","secure-login","server-validation","zero-cost-guard"];
 const key=c=>`${c.context}:${c.integrationId}`;
 const required=e.required.map(key);
 if(new Set(required).size!==required.length||fixed.some(c=>!required.includes(`${c}:15368`)))failures.push("baseline or required context mismatch");
 for(const c of e.required){const matches=e.checks.filter(r=>key(r)===key(c));if(matches.length!==1||matches[0].head!==e.head||matches[0].conclusion!=="success"||matches[0].status!=="completed")failures.push(`missing, ambiguous or non-green check: ${c.context}`);}
 if(!Array.isArray(e.applicableWorkflowIds)||!e.applicableWorkflowIds.length||!Array.isArray(e.runs))failures.push("workflow inventory missing");
 else {
  for(const id of e.applicableWorkflowIds){const matches=e.runs.filter(r=>r.workflowId===id);if(matches.length!==1||matches[0].head!==e.head||matches[0].status!=="completed"||matches[0].conclusion!=="success")failures.push(`workflow not green: ${id}`);}
  if(e.runs.some(r=>r.head!==e.head||r.status!=="completed"||r.conclusion!=="success"))failures.push("returned run not green");
 }
 }
 return {eligible:failures.length===0,risk,failures};
}
