# REFLECT infrastructure handoff — 12 December 2026

## Actual blocker and evidence
The current GitHub connector cannot dispatch a workflow or administer Cloudflare. The existing active workflow P0 Cloudflare Pages read-only diagnostics (ID 428772573) inspects existing commercial configuration; it does not prove preview isolation or provision REFLECT. Do not repurpose its credentials, modify workflows to bypass permissions, or rerun unrelated paid/commercial operations. TinyFish browser is metered and its read-only wallet check showed negative balance; do not incur spend or top up. No direct Cloudflare administration connector was found.

GitHub exact-commit check records show 10 successful Cloudflare Pages checks on inspected pre-skip development revisions. Treat corresponding previews as potentially accessible until provider-side verification; these are synthetic fixtures only. The following deployment detail IDs are recorded for administrator review, not verified public URLs or evidence of current exposure:

| Commit prefix | Deployment ID |
|---|---|
| e091a7c | f61d2a18-e355-41fd-a949-87b9ef308105 |
| 34e8668 | c6eac963-eeb2-4774-9ca9-7107d6814e84 |
| 73fd0af | c1b46b00-0743-425d-8aae-ff5e9d9c51ab |
| abfc60e | dc386a72-fcbc-4a87-b76f-ffc2a63af49b |
| 401d0b2 | 26141034-4671-410e-91e0-b318d073a8f2 |
| 9669627 | 82510a2a-af27-45a0-a5f0-0931cc8fbf3a |
| bd53668 | be994415-a3cb-4e70-82a4-455e4f91d4e3 |
| 0cf3db8 | 96c821db-f576-4669-ad62-71f6eca3a4e8 |
| 95ee17e | d32bc1f3-5d88-47b3-bacb-d0ac99a47de3 |
| dc6e316 | ec946364-f31d-4707-8f75-c664a9b09887 |

Three inspected subsequent skip-prefixed revisions f05290e, 2081755 and f00db2e each report only two GitHub checks, no Cloudflare check. This supports but does not independently prove deployment suppression. Not a complete historical deployment inventory. Review all deployments on the exact branch and any other relevant branches.

## One-time owner action — no purchase
1. Open Cloudflare dashboard > Workers & Pages > kindelora > Settings > Build > Branch control. Preserve production branch main and automatic production builds. Preserve existing preview requirements for other branches; select Custom branches if needed and exclude the prefix pattern feature/reflect-* (40 matching development/launch branches inventoried on 12 December; exclude preview builds only, never main production). If converting All non-Production branches to custom, maintain existing coverage with include wildcard and specific exclusion, checking the resultant config. Do not modify production or existing unrelated rules.
2. Restrict preview deployments through Settings > General > Enable access policy, subject to preserving existing authorised collaborators and free-plan availability. This affects project previews, not production host; verify anonymous denial and authorised access, including existing unique deployment URLs and branch aliases. If a global preview policy would disrupt legitimate work or incur costs, stop and explicitly assess targeted restriction/removal of affected previews. Do not delete production deployments or rollback assets. Confirm publishing directory and exclusion of ops/development artifacts for the eventual release. Official docs: https://developers.cloudflare.com/pages/configuration/branch-build-controls/ and https://developers.cloudflare.com/pages/configuration/preview-deployments/.
3. In Storage & databases > D1 SQL database, check existing database inventory, account free-tier capacity and usage. If capacity permits without upgrade or cost, create a NEW empty isolated staging database named kindelora-reflect-staging. If it already exists, confirm intended ownership and purpose; do not overwrite. Leave it unbound to production and do not execute SQL against existing member, finance or payment databases. Record existence and environment, no credentials. Official docs: https://developers.cloudflare.com/d1/get-started/ and https://developers.cloudflare.com/d1/reference/faq/.

## Phase 2A staging migration package — prepared, not applied
Two separate SQL scripts are staged under ops/reflect-d1:
- phase2a-staging-vault.sql: existing reviewed-candidate vault/entry schema and v2 handoff/session tables; SHA-1 Git blob c5735812a86cdd9b27ac790b1102e5ddf4c8cc0b.
- phase2a-staging-reference.sql: source-only reference mapping schema; SHA-1 Git blob 576fac496794b4d3d039c0699c34985b12aa5b61. Proposed separate staging name kindelora-reflect-source-ref-staging, subject to owner inventory and free capacity; do not bind this DB to the vault runtime.

Both scripts were generated from the existing pinned schema definitions and executed only on separate fresh in-memory SQLite databases. Expected table inventories, integrity checks, foreign-key checks and refusal of repeated creation passed. They are non-idempotent initial-create scripts, not upgrades or a rollback plan. Do not execute against any existing or unverified database. Native D1 execution, binding identities, staging source-member test DB, private service transport, browser tests, retention and rollback remain unverified. These scripts intentionally cover the written-journal and session core only; audio/recording archive migration is not included absent verified recording capability and separate review.

Owner's immediate action remains confirmation of empty kindelora-reflect-staging and preview controls. Record actual name, environment, distinct resource IDs and free capacity without credentials or customer data. Establish a separate synthetic member staging database and reference database within verified free quota before integration; never bind commercial production DB or pepper to the vault staging runtime. No SQL or deployment until approved actual target and independent review. Preserve existing Pages include/exclude rules; prefix exclusion does not retroactively revoke previously published preview URLs.

## 12 December schema preflight update
Owner supplied vault staging UUID f670da2f-3f95-4421-baef-84549a2e80aa and screenshots showing only _cf_KV internal table, successful console read and recovery bookmark. Preview Access enabled in dashboard; saved branch exclusion and actual preview/production access tests remain outstanding. Preflight reproduced nullable TEXT primary keys and invalid expiry types in earlier session/reference schemas. Hardened both staging scripts and corresponding runtime schema definitions with NOT NULL, lowercase 64-character hash/reference checks and positive safe integer expiry checks. Exact original migration blob identities verified locally; revised scripts passed 31 local SQLite assertions including table inventory, integrity, foreign keys, valid inserts, invalid hashes and expiry denial. No native D1 execution, independent review or runtime integration regression rerun in this cycle. Prepare separate empty source-reference and synthetic member staging DBs only within confirmed free capacity; no production bindings, schema execution or real data before required review.

## Gates after owner access
Verify exact staging resource and permitted binding identity. Establish isolated authenticated staging runtime and secure origin with no public test assets; apply reviewed schema only there, execute actual native D1 and secure-origin browser test, establish source session and entitlement integration, verify backup/retention/account deletion/key recovery and independent security/privacy acceptance. Do not enable real member data, change payment/auth production configuration, or merge elevated changes until all required gates and exact-head approval. No actual provider setting, database, test deployment, charge or spend performed during this cycle. Production main remains c10e889493e16de44a379ca99558bcf46937424a.
