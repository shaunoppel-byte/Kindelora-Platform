// Candidate pure evaluator only. Inputs require independently authenticated, paginated exact-revision inventory from a trusted caller. Does not publish a status, authorize merge, or execute PR code.
export function reconcileApplicableCI(input={}){
 const deny=reason=>({eligible:false,failures:[reason]});
 if(!input||typeof input!=="object"||Array.isArray(input))return deny("invalid evidence envelope");
 const {head, expected, runs, checks, extraChecks=[], inventoryVerified=false}=input;
 const fail=[];
 if(!/^[a-f0-9]{40}$/.test(head??"")||inventoryVerified!==true||!Array.isArray(expected)||!expected.length||!Array.isArray(runs)||!Array.isArray(checks)||!Array.isArray(extraChecks))return {eligible:false,failures:["unverified or incomplete inventory"]};
 if([...expected,...runs,...checks,...extraChecks].some(x=>!x||typeof x!=="object"||Array.isArray(x)))return deny("malformed evidence records");
 const ids=new Set(), used=new Set(), suites=new Set();
 const positive=x=>Number.isSafeInteger(x)&&x>0;
 const green=x=>x?.head_sha===head&&x.status==="completed"&&x.conclusion==="success";
 if(runs.some(r=>!positive(r.id))||checks.some(c=>!positive(c.id)))return deny("invalid record identity");
 if(new Set(runs.map(r=>r.id)).size!==runs.length||new Set(checks.map(c=>c.id)).size!==checks.length)fail.push("duplicate records");
 for(const e of expected){
  if(!positive(e?.workflowId)||ids.has(e.workflowId)||!Array.isArray(e.jobs)||!e.jobs.length||e.jobs.some(n=>typeof n!=="string"||!n.trim())||new Set(e.jobs).size!==e.jobs.length){fail.push("invalid expected workflow");continue;}
  ids.add(e.workflowId);
  const matches=runs.filter(r=>r.workflow_id===e.workflowId);
  if(matches.length!==1||!green(matches[0])||!positive(matches[0].check_suite_id)||matches[0].event!=="pull_request"){fail.push("missing, ambiguous or non-green workflow "+e.workflowId);continue;}
  if(suites.has(matches[0].check_suite_id)){fail.push("duplicate workflow check suite");continue;}
  suites.add(matches[0].check_suite_id);
  for(const name of e.jobs){
   const found=checks.filter(c=>c.name===name&&c.check_suite?.id===matches[0].check_suite_id&&c.app?.id===15368);
   if(found.length!==1||!green(found[0])||!positive(found[0].id)||used.has(found[0].id)){fail.push("missing, ambiguous or non-green job "+e.workflowId+"/"+name);continue;}
   used.add(found[0].id);
  }
 }
 if(runs.some(r=>!ids.has(r.workflow_id)||!green(r)))fail.push("unexpected or non-green workflow");
 for(const e of extraChecks){
  const found=checks.filter(c=>c.name===e?.name&&c.app?.id===e?.appId&&!used.has(c.id));
  if(!positive(e?.appId)||typeof e?.name!=="string"||found.length!==1||!green(found[0])||!positive(found[0].id)){fail.push("missing or non-green explicitly allowed extra check");continue;}
  used.add(found[0].id);
 }
 if(checks.some(c=>!used.has(c.id)||!green(c)))fail.push("unaccounted or non-green check");
 return {eligible:fail.length===0,failures:fail};
}
