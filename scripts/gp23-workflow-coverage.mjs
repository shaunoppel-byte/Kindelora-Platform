// Read-only synthetic prototype. Caller must independently authenticate complete immutable tree, reviewed manifest, runs and job pages. Not a merge gate or approval mechanism.
export function verifyWorkflowCoverage(input) {
  const fail = reason => ({verified:false, reason});
  const sha = x => typeof x === "string" && /^[a-f0-9]{40}$/.test(x);
  const path = x => typeof x === "string" && /^\.github\/workflows\/[^/]+\.(?:yml|yaml)$/.test(x);
  const positive = x => Number.isSafeInteger(x) && x > 0;
  if (!input || typeof input !== "object") return fail("missing input");
  const {base,head,baseTree,headTree,manifest,runs,jobsByRun}=input;
  if (!sha(base)||!sha(head)||base===head||!baseTree||!headTree||!manifest||
      baseTree.revision!==base||headTree.revision!==head||baseTree.truncated!==false||headTree.truncated!==false||
      manifest.base!==base||manifest.head!==head||!Array.isArray(manifest.entries)||
      !Array.isArray(runs)||!Array.isArray(jobsByRun)) return fail("invalid or stale snapshot");
  const inventory = tree => {
    if (!Array.isArray(tree.entries)) return null;
    const map = new Map();
    for (const f of tree.entries) {
      if (!f||!path(f.path)||!sha(f.blob)||f.type!=="blob"||f.mode!=="100644"||map.has(f.path)) return null;
      map.set(f.path,f.blob);
    }
    return map;
  };
  const b=inventory(baseTree), h=inventory(headTree);
  if (!b||!h||!h.size) return fail("invalid workflow tree");
  const union=new Set([...b.keys(),...h.keys()]);
  const entries=new Map(), ids=new Set();
  for (const e of manifest.entries) {
    if (!e||!union.has(e.path)||entries.has(e.path)||e.baseBlob!==(b.get(e.path)??null)||
        e.headBlob!==(h.get(e.path)??null)||typeof e.reason!=="string"||!e.reason.trim()||
        !["required","not-applicable","removed"].includes(e.disposition)) return fail("unreviewed or inconsistent manifest entry");
    if (e.disposition==="removed") {
      if(h.has(e.path)||e.workflowId!==null) return fail("invalid removal");
    } else {
      if(!h.has(e.path)||!positive(e.workflowId)||ids.has(e.workflowId)) return fail("invalid workflow identity");
      ids.add(e.workflowId);
    }
    if (e.disposition==="required") {
      if(!Array.isArray(e.requiredJobs)||!e.requiredJobs.length||
         !Array.isArray(e.allowedSkippedJobs)||[...e.requiredJobs,...e.allowedSkippedJobs].some(x=>typeof x!=="string"||!x.trim())||
         new Set([...e.requiredJobs,...e.allowedSkippedJobs]).size!==e.requiredJobs.length+e.allowedSkippedJobs.length)
         return fail("missing or ambiguous job inventory");
    }
    entries.set(e.path,e);
  }
  if(entries.size!==union.size) return fail("incomplete workflow manifest");
  const required=[...entries.values()].filter(e=>e.disposition==="required");
  if(!required.length) return fail("empty required scope");
  const byId=new Map(required.map(e=>[e.workflowId,e]));
  const seen=new Set(), seenRun=new Set(), seenJob=new Set();
  for(const run of runs){
    if(!run||!positive(run.id)||seenRun.has(run.id)||!byId.has(run.workflow_id)||seen.has(run.workflow_id)||
       run.head_sha!==head||run.event!=="pull_request"||run.status!=="completed"||run.conclusion!=="success"||
       !positive(run.run_attempt)||run.path!==byId.get(run.workflow_id).path) return fail("unknown, duplicate, stale or non-green workflow");
    seen.add(run.workflow_id);seenRun.add(run.id);
    const matches=jobsByRun.filter(x=>x?.runId===run.id);
    if(matches.length!==1||matches[0].attempt!==run.run_attempt||matches[0].complete!==true||
       !Array.isArray(matches[0].jobs)||matches[0].total!==matches[0].jobs.length) return fail("incomplete or stale job inventory");
    const e=byId.get(run.workflow_id), names=new Set();
    for(const job of matches[0].jobs){
      if(!job||!positive(job.id)||seenJob.has(job.id)||names.has(job.name)||job.status!=="completed"||
          !(e.requiredJobs.includes(job.name)||e.allowedSkippedJobs.includes(job.name))||
          (e.requiredJobs.includes(job.name)?job.conclusion!=="success":!["success","skipped"].includes(job.conclusion)))
        return fail("unknown, duplicate or non-green job");
      seenJob.add(job.id);names.add(job.name);
    }
    if(e.requiredJobs.some(n=>!names.has(n))) return fail("missing required job");
  }
  if(seen.size!==required.length||jobsByRun.length!==runs.length) return fail("missing required workflow or unexpected job inventory");
  return {verified:true,requiredWorkflows:required.length,observedJobs:seenJob.size};
}
