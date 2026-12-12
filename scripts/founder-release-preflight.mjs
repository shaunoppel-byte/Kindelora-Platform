// Read-only procedural preflight. Evidence must be independently collected from authenticated GitHub and reviewed; supplied flags are not self-authorizing. Does not merge or alter rules. Not a server-enforced full-CI gate.
export function evaluateFounderRelease({first,second,approval,review,ci,cutover}={}){
 const fail=reason=>({eligible:false,reason});
 try{
  const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
  const p=first,q=second;
  if(!p||!q||!sha(p.head)||!sha(p.base)||p.head===p.base||!Number.isSafeInteger(p.pr)||p.pr<1||p.repository!=="shaunoppel-byte/Kindelora-Platform")return fail("invalid revision");
  for(const s of [p,q]){
   if(s.repository!==p.repository||s.pr!==p.pr||s.head!==p.head||s.base!==p.base||s.main!==p.base)return fail("revision moved");
   if(s.open!==true||s.draft!==false||s.mergeable!==true||s.upToDate!==true||s.conversationsResolved!==true)return fail("PR not ready");
   if(s.rulesVerified!==true||s.noBypass!==true||s.permanentRuleId!==29143573||s.temporaryLockActive!==false||s.nativeAutoMerge!==false)return fail("release controls not ready");
   if(!Array.isArray(s.required)||!Array.isArray(s.checks)||!Array.isArray(s.runs)||!Array.isArray(s.files)||!s.files.length||s.inventoryComplete!==true)return fail("incomplete evidence");
   const baseline=["validate","secure-login","server-validation","zero-cost-guard"];
   const key=c=>c.context+":"+c.integrationId;
   const keys=s.required.map(key);
   if(new Set(keys).size!==keys.length||baseline.some(n=>!keys.includes(n+":15368")))return fail("missing trusted baseline");
   for(const c of s.required){const m=s.checks.filter(x=>x.name===c.context&&x.appId===c.integrationId);if(m.length!==1||m[0].head!==p.head||m[0].status!=="completed"||m[0].conclusion!=="success")return fail("required check not green");}
   for(const records of [s.checks,s.runs]){
    if(!records.length||new Set(records.map(x=>x.id)).size!==records.length||records.some(x=>!Number.isSafeInteger(x.id)||x.id<1||x.head!==p.head||x.status!=="completed"||x.conclusion!=="success"))return fail("non-green, stale or duplicate evidence");
   }
  }
  const canonical=x=>Array.isArray(x)?x.map(canonical).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
  if(JSON.stringify(canonical(p))!==JSON.stringify(canonical(q)))return fail("evidence changed");
  const bound=x=>x?.repository===p.repository&&x.pr===p.pr&&x.head===p.head&&x.base===p.base;
  if(!cutover||cutover.verified!==true||cutover.ownerAcceptedResidualRisk!==true)return fail("transition not validated");
  if(!bound(approval)||approval.scopeVerified!==true)return fail("founder approval missing or stale");
  if(!bound(review)||review.accepted!==true||review.kind!=="automated"||review.rollbackVerified!==true||review.limitationsRecorded!==true||review.protectedPathsVerified!==true)return fail("review or rollback missing");
  if(!bound(ci)||ci.eligible!==true||ci.inventoryVerified!==true||!Array.isArray(ci.runIds)||!Array.isArray(ci.checkIds)||JSON.stringify([...ci.runIds].sort())!==JSON.stringify(p.runs.map(x=>x.id).sort())||JSON.stringify([...ci.checkIds].sort())!==JSON.stringify(p.checks.map(x=>x.id).sort()))return fail("full CI reconciliation missing");
  return {eligible:true,head:p.head,base:p.base,pr:p.pr};
 }catch{return fail("invalid or unavailable evidence");}
}
