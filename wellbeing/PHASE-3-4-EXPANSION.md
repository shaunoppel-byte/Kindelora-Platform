# Wellbeing expansion — phases 3 and 4

This is an additive expansion of the already released six-experience hub, not a repeat of initial activation. Phase 3 progressively expands the approved recording library. Phase 4 completes coverage towards the existing 60-session category targets and verifies full production website/app quality.

| Category | Target |
|---|---:|
| Breathe | 10 |
| Sleep | 10 |
| Reset | 10 |
| Meditate | 10 |
| Soundscapes | 15 |
| Daily Calm | 5 |
| Total | 60 |

The runtime supports 70 IDs to preserve legacy sleep/reset slots. Extra slots must not offset unmet targets in other categories. Do not equate registrations, drafts or package approval with live playback.

## Parallel workstreams
- Acquire rights-cleared candidates, prioritising soundscapes and sleep; prepare remaining categories concurrently.
- Validate rights, attribution, exact hashes, editorial acceptance and full decoding using existing approval policy. Existing pinned founder-technical approvals must not be extrapolated to arbitrary new recordings.
- Prepare and audit each accepted batch using prepare-release.mjs and audit-upload-plan.mjs.
- Obtain authorised private current production catalogue readback and matching storage inventory. Do not assume it still contains exactly six sessions.
- Run the offline additive planner against that exact baseline and audited batch:

    node wellbeing/plan-additive-release.mjs PRIVATE_BASELINE.json AUDITED_BATCH PRIVATE_PLAN.json

The planner rejects collisions, invalid entries, incomplete acceptance evidence or changed bytes, preserves existing entries, and computes per-category gaps. The plan is private, not a production publication instruction. It does not write R2, change flags or grant access.

## Publication gates (implementation and verification outstanding)
Stage new audio/session objects with conditional create-only writes, exact digest/metadata verification and private Preview parity. Reconcile already-present objects only on identical bytes and metadata. Verify all previously released sessions and new sessions in staging. Establish free-tier capacity and explicit authorised production transfer. Publish merged catalogue last using an atomic conditional write against the exact verified original catalogue version/ETag; never use an unconditional overwrite. Stop on concurrent catalogue change. Retain the prior catalogue bytes/ETag and conditional rollback mechanism; do not remove previously released content or disable the already live hub as a routine expansion step. Never reuse initial inactive-only release scripts unchanged. Verify guest/free denial, PLUS playback, seek, resume, stop, cache exclusion, desktop/mobile browser and installed-app parity. Preserve registration, PayFast, pricing, ordinary member data and current release flags; no charges. Keep evidence private. Only count actual released recordings after authenticated production readback and playback.

Do not claim Phase 3 or 4 completed based on this planner or a merge. Track category coverage, verified production playback and unresolved gates separately.
