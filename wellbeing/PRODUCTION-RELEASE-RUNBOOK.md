# Combined initial Wellbeing release — production execution

Scope: one accepted recording in each of six services. 88/100 currently verified; no increase until installed App proof and cleanup, then production proof. The 60-session expansion is not included.

## Single consolidated workflow

`wellbeing-production-release.yml` runs read-only production readiness on merge. It does not activate on push. One manual main-branch dispatch with `APPROVED_SIX_PRODUCTION_FREE_HEADROOM_VERIFIED` performs all remaining approved production operations if prerequisites succeed. Check the real free-tier headroom before dispatch. Uses existing scoped Cloudflare credentials; no paid services or charge creation. Exact successful installed acceptance run 47290205275 must be independently verified by the workflow; if it fails, do not dispatch. Preview transfer and recovery evidence is pinned as well. If a replacement installed-app test is needed, update the exact proof pin with verified results before release.

Production QA requires existing authorised distinct FREE and PLUS QA sessions, supplied securely through protected environment secrets WELLBEING_PRODUCTION_QA_FREE_SESSION and WELLBEING_PRODUCTION_QA_PLUS_SESSION (64-hex session value only). Do not share session values in chat, issues, commits or logs. If unavailable, stop before writes; never create fake paid subscriptions or modify existing accounts to manufacture entitlement. No production D1 mutation, login submission, payment POST or real charging. Existing authenticated read-only QA sessions are independently verified before any write.

## Operation

1. Verify main commit, exact staging proof, private storage and isolated D1, disabled flags, public registration/login readiness, current checkout GET guard, existing authorised entitlement sessions, and a known-good canonical production deployment.
2. Reconstruct exact approved package, verify Preview bytes/metadata and inventory, transfer 13 objects using conditional creation only, verify private production byte readback; existing identical partial transfer may resume, differing objects stop. Catalogue last.
3. Patch only the Wellbeing release flag, compare every other reported production and Preview configuration field, redeploy exact main SHA, require canonical deployment identity. Never change authentication, PayFast or registration configuration.
4. Verify all six actual production digests, range responses, access denials and PLUS access, browser playback in desktop and mobile viewport, and registration/login public readiness. Checkout GET regression is not proof of actual paid transaction; none attempted. Production physical mobile installed App remains untested. No subjective audio score asserted.
5. On caught failure restore original release flag, roll back only the exact owned deployment to captured known-good production ID, verify inactive guard and regression. Stop for manual recovery on unrelated concurrent config/deployment change. If runner interrupted, rollback may not execute: use Cloudflare dashboard to restore original inactive Wellbeing flag, select previous healthy production deployment, verify canonical inactive guard and original registration/login readiness; do not delete private media or alter PayFast. See https://developers.cloudflare.com/pages/configuration/rollbacks/ .

Never claim 100% without successful actual release evidence. No automatic release on merge. Preserve fixed baseline and report prior/current percentage with delta after verified merge. Physical mobile device limitations remain explicit. 
