# Founder-approved release: staged cutover runbook

Status: founder direction approved 12 December 2026; technical transition NOT active. Existing controls and containment remain binding.

## Single approval and release procedure
1. Capture the user's approved scope and current exact PR head/base, risk classification and separate release approval where applicable. Changed elevated revisions require renewed exact-revision approval; never infer commercial permission.
2. Review complete changed paths/diff, relevant protected code, security, privacy, commercial and rollback controls; derive applicable workflows/jobs from immutable definitions and actual triggers. No unreviewed conditional omission.
3. Fetch all pages of current exact-head workflow runs/checks. Match expected workflow ID, job, suite, trusted App and latest attempt. Reject missing, red, pending, stale, conflicting or unknown records; document justified non-applicability. CI alone is not release acceptance.
4. Verify active branch rules, baseline trusted required contexts, mergeability, resolved discussions, no bypass, current base/head and approval. Revalidate immediately before guarded expected-head-SHA merge. Native auto-merge stays disabled.
5. Verify merged revision and actual production Website/PWA deployment, smoke tests, protected journeys and rollback; separately record physical installed App evidence. Fix-on-Fail via protected PR, not direct main push.

## One-time transition (not yet executed)
- Preserve production protection 29143573. Existing required contexts validate, secure-login, server-validation, zero-cost-guard from App 15368; strict up-to-date, PR and conversation requirements; no bypass.
- Demonstrate the simplified guarded procedure in isolation with positive and negative cases (failed nonrequired CI, missing CI, stale SHA, changed base, unresolved discussion, wrong source, elevated approval absent). Record actual server enforcement separately from client checks. Existing server does not enforce every conditional workflow.
- Explicit owner approval of residual risk: a different merge client can potentially merge with only server-required checks; final read/merge race is not eliminated by expected-head alone. If unacceptable, retain lock and strengthen server enforcement.
- Only after validated and approved transition, authorized administrator retires temporary update lock 29273758 (no change to permanent production protection). Re-read effective rules. Current connector has no ruleset write operation. Do not bypass or disable via workflow credentials.
- Reconcile #1411 REFLECT and #1410 commercial candidate separately, revalidate current exact head/base and all applicable QA. #1412 bespoke host approach may be archived unmerged after transition succeeds. No real payment changes or charges.
- Canonical Group policy adoption tracked in #45. No paid resources. No claim of release on policy commit alone.

## Procedural preflight candidate
`node --test scripts/founder-release-preflight.test.mjs` exercises 20 synthetic cases. The exact candidate functions also passed all 20 cases in the isolated engineering execution environment before commit. This is a read-only double-snapshot check consuming authenticated reviewed evidence, not an actual merge controller or server enforcement. It requires independently reconciled exact CI record IDs, founder scope/review evidence and verified cutover. No automatic inventory/approval assertions. Existing sandbox App enforcement does not substitute for the simplified transition validation; actual protected sandbox exercise and owner-admin cutover remain outstanding. No new host or credential required by this procedural component.
