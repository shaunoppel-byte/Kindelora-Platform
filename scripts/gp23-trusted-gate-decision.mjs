import {evaluateRelease} from './gp23-release-evidence.mjs';
import {verifyBaselineProvenance} from './gp23-check-provenance.mjs';
import {reconcileApplicableCI} from './gp23-full-ci-reconciliation.mjs';

// Trusted-service candidate. Never expose this as an endpoint accepting PR-supplied evidence.
// The deployment must pin this implementation, the installed app identity, and trusted evidence providers outside PR control.
// No credentials, network writes, check publication, or merge capability in this module.
export function decideTrustedGate({snapshot:s, evidence:e, gate:g}={}){
 const deny=(...failures)=>({eligible:false,failures});
 try {
  if(!s||!e||!g||g.context!=='GP-23 / full release gate'||!Number.isSafeInteger(g.appId)||g.appId<=0||g.appId===15368||g.appId===85455)return deny('dedicated gate identity not configured');
  if(e.head!==s.head||e.base!==s.base||e.repository!==g.repository||e.prNumber!==g.prNumber||e.inventoryVerified!==true||!Array.isArray(e.expected)||!Array.isArray(s.rawChecks)||!Array.isArray(s.rawRuns)||!Array.isArray(s.required))return deny('unbound or incomplete evidence');
  if(s.rulesVerified!==true||s.noBypass!==true||s.upToDate!==true||s.observedHead!==s.head||s.observedBase!==s.base)return deny('revision or protection mismatch');
  const required=s.required.filter(c=>c.context===g.context);
  if(required.length!==1||required[0].integrationId!==g.appId)return deny('dedicated gate not required by verified production ruleset');
  const own=s.rawChecks.filter(c=>c.name===g.context);
  if(own.length>1||own.some(c=>c.app?.id!==g.appId||c.head_sha!==s.head))return deny('ambiguous or spoofed gate check');
  // Avoid circularity: the dedicated gate is the decision being calculated, not an upstream CI result.
  const checks=s.rawChecks.filter(c=>c.name!==g.context);
  const p=verifyBaselineProvenance({head:s.head,base:s.base,checks,runs:s.rawRuns,workflowBlobs:e.workflowBlobs});
  const ci=reconcileApplicableCI({head:s.head,expected:e.expected,runs:s.rawRuns,checks,extraChecks:e.extraChecks??[],inventoryVerified:e.inventoryVerified});
  const release=evaluateRelease({...s,required:s.required.filter(c=>c.context!==g.context),checks:checks.map(c=>({context:c.name,integrationId:c.app?.id,head:c.head_sha,status:c.status,conclusion:c.conclusion})),runs:s.rawRuns.map(r=>({workflowId:r.workflow_id,head:r.head_sha,status:r.status,conclusion:r.conclusion})),ciInventoryComplete:ci.eligible,applicableWorkflowIds:e.expected.map(w=>w.workflowId),protectedContentUnchanged:e.protectedContentUnchanged===true,review:e.review,founderApproval:e.founderApproval});
  return {eligible:p.verified&&ci.eligible&&release.eligible,risk:release.risk,failures:[...p.failures,...ci.failures,...release.failures]};
 } catch {return deny('malformed or unsupported evidence');}
}
