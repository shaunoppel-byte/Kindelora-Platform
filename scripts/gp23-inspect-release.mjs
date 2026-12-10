import {collectReleaseSnapshot} from './gp23-github-snapshot.mjs';
import {verifyBaselineProvenance} from './gp23-check-provenance.mjs';
import {evaluateRelease} from './gp23-release-evidence.mjs';

// Read-only orchestration. Never executes changed PR code or issues a merge.
// A trusted caller supplies repository-scoped GitHub GET and immutable blob reads.
// Missing review or applicable workflow evidence is intentionally not inferred.
const paths=['.github/workflows/static-qa.yml','.github/workflows/p0-secure-login-contract.yml','.github/workflows/payfast-itn-server-validation.yml','.github/workflows/zero-cost-guard.yml'];
export async function inspectRelease({get,readBlobSha,prNumber,ruleId}){
 const snapshot=await collectReleaseSnapshot(get,prNumber,ruleId);
 const {head,base}=snapshot;
 const workflowBlobs=await Promise.all(paths.map(async path=>({
  path,head,base,baseBlob:await readBlobSha(path,base),headBlob:await readBlobSha(path,head)
 })));
 const provenance=verifyBaselineProvenance({head,base,checks:snapshot.rawChecks,runs:snapshot.rawRuns,workflowBlobs});
 // The raw snapshot has no reviewed scope, full CI inventory or founder approval.
 // Keep it that way. This function can only report a blocked release decision.
 const decision=evaluateRelease(snapshot);
 const failures=[...decision.failures,...provenance.failures];
 if(!provenance.verified)failures.push('baseline provenance not verified');
 return {head,base,baselineProvenanceVerified:provenance.verified,
  decision:{eligible:false,risk:decision.risk,failures},
  counts:{files:snapshot.files.length,checks:snapshot.checks.length,runs:snapshot.runs.length},
  reviewRequirement:snapshot.reviewRequirement};
}
