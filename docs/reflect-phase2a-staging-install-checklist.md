# REFLECT Phase 2A — consolidated staging installation and review checklist
12 December 2026 | Release tracker #1413 | Migration baseline 29d9d2f98bff41918deb0ee5415371271960c256
**HOLD: prepared for independent review, not approved for execution or deployment.**

## Exact target mapping
All names/IDs are owner-reported; screenshots evidence empty application inventories, successful console queries and recovery bookmarks, not actual runtime bindings. Do not copy these identifiers into another business or a production configuration.

| Dedicated staging database | Owner-supplied UUID | Reviewed-candidate migration path (relative to ops/reflect-d1/) | Git blob SHA |
|---|---|---|---|
| kindelora-reflect-staging | f670da2f-3f95-4421-baef-84549a2e80aa | phase2a-staging-vault.sql | c5735812a86cdd9b27ac790b1102e5ddf4c8cc0b |
| kindelora-reflect-source-ref-staging | 8d37aa61-d7fd-4eca-b6ae-d414b2b30b72 | phase2a-staging-reference.sql | 576fac496794b4d3d039c0699c34985b12aa5b61 |
| kindelora-reflect-member-staging | 7bd24ce0-7d25-4121-8b83-ab02f9650e91 | phase2a-staging-member.sql | 8f6ff187e3e1d63903e6e11b608110165fae049e |

## Preflight — all must be evidenced before SQL execution
- [ ] Independent qualified reviewer signs off exact migration blobs and staging-only use. Local author QA does not satisfy this gate. Review constraints, foreign keys, expiry representation, synthetic identity restriction, recovery and retention, failure/partial-install handling; no real member data, secrets, payment or trial activation.
- [ ] Operator rechecks exact database name and UUID in Cloudflare, verifies distinct empty resources, no production bindings, free-tier capacity and absence of live data.
- [ ] Record fresh pre-installation /bookmark for each target; earlier bookmarks are recorded in #1413 but retention and actual restore behavior are not independently verified.
- [ ] Verify approved scripts against pinned blobs; do not use an older copy or combine scripts across databases.
- [ ] Confirm scope is written-journal/session core only; synthetic member fixture lacks full registration, PayFast and trial schemas. No recording archive migration here.

## Execution sequence — only after preflight
Keep all three resources unbound to production. In each target's Console, recheck name and inventory. Apply ONLY its approved script, one target at a time; stop on first failure, record error and inspect inventory. Scripts are initial-create, non-idempotent, not upgrades. If dashboard accepts only one statement at a time, apply in file order and verify each statement. Do not blindly retry, DROP, restore or edit provider internal tables. Do not assume a batch is atomic.

1. Synthetic member staging: phase2a-staging-member.sql (5 application tables).
2. Source-reference staging: phase2a-staging-reference.sql (1 application table, 1 explicit index).
3. Vault staging: phase2a-staging-vault.sql (4 application tables, 2 explicit indexes).

Read-only inventory after each installation:
```sql
SELECT name, type FROM sqlite_schema
WHERE name NOT LIKE 'sqlite_%' AND name <> '_cf_KV'
ORDER BY type, name;
```

Expected inventories:
- Member: member_sessions, members, plus_complimentary_grants, plus_customers, plus_subscriptions; no explicit indexes.
- Reference: reflect_source_ref; reflect_source_ref_expiry.
- Vault: reflect_entry, reflect_handoff_v2, reflect_session, reflect_vault; reflect_handoff_v2_expiry, reflect_session_expiry.
- Provider-managed internal objects are not part of this inventory; unexpected objects must be investigated, never deleted by assumption.

Verify actual schema definition and row counts; expect zero application rows at initial installation. Preserve screenshots/SQL result evidence with target identity. No credentials in issue, logs or screenshots. If a partial install occurs, stop before any next database. Recovery is an independently reviewed operator action on the verified isolated target, never a production restore; confirm bookmark validity and no intervening data before any restore. Record resulting schema and fresh bookmark after successful install.

## Runtime integration — separate gate
The vault public runtime must receive only the vault staging D1 binding and approved private authority transport. Source authority receives the synthetic member and reference staging bindings only. Source-side issuance transport, service binding identity, private worker exposure, staging-only source/vault origins, no sensitive logs, quotas/timeouts, expiry cleanup, native D1 consistency and browser transfer still need implementation or verification. Never provide commercial DB, production pepper or billing credentials to staging. Retain preview Access policy and verify anonymous denial and authorized access; branch exclusion persistence unresolved. Build output / requires explicit artifact exclusion review. No staged real-user collection or deployment until relevant gates are satisfied.

## Review evidence and limits
At baseline, GitHub comparison to main returned 68 commits ahead, 0 behind, 127 changed files, all docs/ops. Previous exact-schema local tests are recorded in #1413 (25/25 most recent targeted suite; not independent security review or actual D1). Current connector cannot establish an independent reviewer roster (collaborator listing unsupported). Do not self-approve or infer sign-off. Independent reviewer must record name/authority, exact hashes, findings and decision in #1413. All six release gates remain open. No schema execution or new QA claimed by this document.
