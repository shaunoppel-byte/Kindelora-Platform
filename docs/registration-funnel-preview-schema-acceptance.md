# Registration cohort: preview-only schema acceptance and recovery

**Candidate, 16 December 2026. No production migration, flag activation or customer-data processing authorised by this document.** Refs #1053, #1374, #1422 and #1389; governing GP-13, 15–19, 23. Base `53363cc759281b5eb925fbf12a6a5bc62f66ba2d`.

## Verified starting point
- #1422 merged at the above commit; 90/90 returned main push workflows successful and Cloudflare canonical production deployed that exact revision. This is not a claim of activation or proof of the required-review history. All marketing, cohort and trial source flags remain absent; production marketing dataset binding absent.
- Pages preview `DB` binds to the existing `kindelora-wellbeing-preview` D1 database; its UUID is different from every production D1 binding. D1 returned file size 143,360 bytes and a Time Travel bookmark successfully. A fresh bookmark is mandatory immediately before any authorised migration; do not publish identifiers, bookmarks, or account rows. The provider database version label is not an environment indicator; binding identity is decisive.
- A read-only sqlite_master inventory returned five required base tables and four explicit indexes. Eight definitions matched the local canonical baseline literally; the ninth differed only by a standalone SQL comment (no structural difference). All nine matched after excluding only standalone comment lines. Query metadata: 40 rows read, 0 written. No customer rows exported.
- Missing cohort dependencies: `plus_order_quotes`, `plus_payment_reconciliations`, `plus_payfast_recurring_links`. The exact existing migrations below also create a fourth table `plus_payfast_renewal_events` and three explicit indexes; do not truncate or rewrite the migration to hide this scope.
- Billing Read remains required for independent account-tier verification; do not upgrade, create paid resources, install extra service or assume unlimited free capacity.

## Immutable candidate migration inputs
Ordered, byte-verified against the base commit. Both files are unchanged by this PR.

|Order|Repository file|Git blob SHA-1|SHA-256|
|---|---|---|---|
|1|`migrations/0006_plus_order_quotes.sql`|`41a99dee9e0357beebbd0dd20c07859142936ed3`|`0d50898cbbe056503c2e67732092f39923eb5b71c96632906901358c6d95bd8c`|
|2|`migrations/20261123_plus_payfast_recurring_linkage.sql`|`df791445bd03c927380b954cdff062143327b1f6`|`44f379613b75271a8fd063e6bd7a2f9da267b97ecf04d4315cf5eac6be763f26`|

Migration 1 creates quote and reconciliation tables; migration 2 adds recurring linkage **and renewal ledger** (not an activation or a real payment). There are no INSERT/UPDATE/DELETE or data-backfill statements; no new credentials, flags, or schema changes beyond pinned additive definitions. The recurrence schema contains a provider token field; never put real tokens or payments in the preview database. Do not apply the unrelated renewal atomic guard migration merely because it exists.

## Local rehearsal (source acceptance only)
`node --test tests/registration-funnel.test.mjs` on Node 24.24.0: **12/12 pass** including 3 new migration-specific cases. In-memory SQLite from canonical baseline and synthetic rows only; no Cloudflare writes. Cases:
1. Reproduce missing tables, add all four expected tables and three explicit indexes; existing table/index definitions and seeded synthetic member/customer/order/subscription/event rows unchanged, added tables empty, repeat exactly without changes, foreign key check clear.
2. Exact existing production cohort query correctly rejects incomplete schema. After migration, returns one verified synthetic registration and no prepared/paid evidence. Add synthetic approved quote, then synthetic reconciliation/recurring linkage and COMPLETE event; only the complete evidence produces synthetic paid count; no identity or PII is returned.
3. Orphan receipt and duplicate receipt reference rejected by underlying constraints. No real transactions, entitlement, payment provider or network invocation.

These tests do not establish remote D1 query capacity, D1 migration transport semantics, actual proof of a live customer, production visitor traffic, or permission to activate. The existing source endpoint rejects preview origin; do not bypass that gate.

## Remote execution gate (separate, explicit approval)
- [ ] Founder approves the exact two unchanged, pinned migrations on **only** `kindelora-wellbeing-preview` and the full four-table/three-index scope; applicable GP-23 review complete. Keep draft until applicable review and exact-head CI are confirmed. No approval for production bind/flags/charges.
- [ ] Reverify canonical Pages preview database UUID, absence from **all** production bindings, project/environment, exact current migration blob hashes, pre-migration schema and expected plan/capacity (Billing Read or equivalent authorised evidence). Check preview user impact and no concurrent migration or deploy. Do not assume the REFLECT staging approval applies to this distinct DB.
- [ ] Obtain a fresh, isolated preview D1 Time Travel bookmark and securely retain it; verify recovery procedure and access without executing a restore. Recheck identity immediately before each provider call. If any identity, source, quota, review, recovery, or concurrent-change check fails: stop; leave flags absent/off.
- [ ] Use supported D1 execution of pinned files only, in order. No production or shared customer DB, no synthetic inserts into remote shared preview without separate permission. Independently query schema after each authorised file; verify expected objects, pre-existing structures, no unrelated DDL or writes, no unexpected changes. Provider failure/partial state: stop and inspect; do not retry blind. Recovery restores entire isolated D1 and could overwrite concurrent preview writes; do not restore without verifying isolation/concurrency and explicit rollback authority. If no conflicts, choose reviewed recovery/forward fix per actual result.
- [ ] After schema-only acceptance, separately verify representative synthetic query execution and D1 capacity in an approved isolated test context, source semantics and real browser/mobile acceptance; production owner report source flag remains off. Additional separate production clearance needed for cohort source. Marketing/visitor tracking and trial ledger have independent blockers and approvals.

Group inheritance: reusable non-production rehearsal/test contract and source-separated rollout. Each brand must independently pin its own migrations, credentials, bindings, synthetic data, free-tier and privacy checks. No copied KIN identity or production data. No additional spend.

## 16 December: executed preview schema and CTE-only provider verification

Founder approved the exact two pinned migrations from #1423 on the isolated preview only. Applied once in order via D1 REST: 3/3 + 5/5 statements successful; four table and three explicit index definitions match canonical SQLite literally, all 17 original named schema objects and five relevant existing table counts unchanged, four new tables empty, zero foreign-key violations. Storage 143,360 to 204,800 bytes; 18 provider-metered schema/index rows written, 0 DML changes. See #1423 comments for recovery timestamps and exact approval. Do not publish recovery bookmarks, identifiers, or account rows.

**Provider synthetic qualification without remote fixture inserts.** At exact production source blob `215ea8e7feb75eda8e76567e40e07e80a8336dd5`, six fixed synthetic CTE fixtures shadow all eight unqualified table names, then prepend them to the captured unchanged query body. Local SQLite :memory: has no physical tables; actual source function is exercised against the fixture statement; reject any persistent read/write opcode, qualified physical access or mutation. Existing 12 tests + 7 new tests = 19/19 passed on exact base. Remote D1 `EXPLAIN` for each fixture confirmed zero `OpenRead`, `OpenWrite`, `VOpen`, `VUpdate`, `ReopenIdx` opcodes, 0 rows read/written during explain. All six actual synthetic query results matched all nine expected aggregate fields; zero remote writes; provider charged-row accounting 1,054 reads of inline fixture work, not physical customer reads. SQL duration 1.05–2.86 ms on small synthetic examples, **not** representative production D1 latency. Initial strict assumption of zero metered CTE reads stopped the first test despite correct counts; validated provider bytecode before proceeding with the other five under a bounded 5,000 reads/case ceiling. No query repeated for the first case. Four newly installed tables remained empty after testing; no production flag, binding or schema changes.

| Synthetic scenario | Registered | Verified | Prepared | Paid | Matured | Matured paid | Invalid rows |
|---|---:|---:|---:|---:|---:|---:|---:|
| Mixed, duplicates, excluded owner/QA, immature | 8 | 7 | 7 | 2 | 7 | 1 | 0 |
| Empty | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Malformed/future records (must reject aggregate) | 1 | 0 | 0 | 0 | 1 | 0 | 3 |
| Window/cutoff boundary | 3 | 2 | 0 | 0 | 2 | 0 | 0 |
| Quote/receipt/event/source mismatches | 5 | 5 | 3 | 0 | 5 | 0 | 0 |
| Immature paid only (matured rate unavailable) | 1 | 1 | 1 | 1 | 0 | 0 | 0 |

All numbers above are **synthetic test fixtures, never business or website statistics**.

**Production source metadata only:** canonical deployed revision `fee1f7510635a1fc2c1ba2c7d165e72e236e2a23`; production schema has all 8/8 cohort prerequisites and 2/2 trial prerequisites, distinct DB from preview, owner ID configured, verification flags absent. The existing already-approved Customer Performance totals were separately rechecked via a bounded read-only aggregate query with the owner ID used privately inside the provider call (4 rows read, 0 written; no account identifiers exported). Actual counts delivered only to owner in chat; not a live UI parity test. No new registration cohort, trial or traffic production aggregate was executed/published. Schema presence and synthetic checks are not sufficient to activate.

**Remaining gates:** representative D1 performance/budget on independently approved synthetic isolated context (local 10,000 test remains separate, CTE tests small); real authenticated owner and browser/mobile acceptance, source semantics and exact production clearance for registration cohort/verified trial; no activation on absent flags. Marketing traffic remains unrelated to the cohort schema: resolve scoped abuse/no-overage and consent, production binding and flags separately, do not treat requests or synthetic data as visits. Direct subscription billing read still restricted; actual D1 usage safely within included allowances, no new service or expenditure authorized. GP-23 review, exact-head CI, no bypass of gates. Group applicability follows source-separated isolation and no shared data.
