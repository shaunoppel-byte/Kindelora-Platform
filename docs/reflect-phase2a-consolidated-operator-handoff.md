# REFLECT Phase 2A — consolidated operator handoff
12 December 2026 | #1413 / #1414 | One narrow, approved staging-only procedure
Status: HOLD for actual account capacity and binding isolation evidence; no SQL writes yet.

## Already completed — do not repeat absent drift
Owner approved the narrow review transition (#1414 comment 7657322086). Exact migration file hashes were verified and 12/12 offline tests passed. All three current database UUIDs, zero-application-table dashboard views and fresh recovery bookmarks were owner-evidenced 20:24–20:31 SAST on 12 December (last consolidated record #1414 comment 7657483659). Keep these references in the existing tracker. No restore was performed. Recheck only if identity, state or bookmark freshness changes. No credentials in screenshots or issues.

## One consolidated read-only administrator session
1. Account capacity: in the Cloudflare dashboard inspect Workers plan/subscriptions and the account D1 usage view or billing usage (where available). Record current plan, D1 daily aggregate rows read/written and total storage. Free limits: 5 million reads/day, 100,000 writes/day, 5 GB aggregate, 500 MB per DB, 10 DBs/account. Owner's list already shows 10 existing databases: no new database, upgrade or deletion. Confirm sufficient headroom for initial DDL and QA, preserving capacity for existing services. If usage or plan cannot be established, stop. A per-database overview alone is insufficient. Billing navigation: Manage Account > Billing > Subscriptions and Billable Usage if offered; D1 product overview may show usage. Do not alter billing.
2. Binding isolation: Compute > Workers & Pages. Inspect existing deployed apps' actual D1 bindings, especially KINDELORA Pages production (and preview) under Settings > Bindings, and Workers under Bindings. Verify none of the three exact REFLECT staging UUIDs is bound to an existing production or unintended environment. A project list or a repository config alone is not evidence; obtain the actual binding inventory for relevant deployments, or stop if unavailable. No adding, removing or changing bindings. Do not deploy.
3. Return capacity and binding evidence in one message, not one screenshot per chat turn. If uncertain, report the missing item, no need to redo earlier database evidence. Mask credentials, billing identifiers and unrelated personal details. Assistant checks evidence against #1414 and records eligibility; no second approval of same procedure.

## Installation sequence (only after the actual preflight is accepted)
Use the exact original pinned files below, in order. All paths relative to ops/reflect-d1 at fbb549cddff08811d9959f554cfd4c124cd4a6f8. Check selected target name and UUID against the pinned installation checklist; do not reuse commercial database or copy files between roles. If UI only accepts individual statements, use original statement order; stop on first failure and report error/inventory. Do not run DROP, restore, blind retries or seed real records. Verify schema definitions, zero application row counts and a fresh post-install bookmark after each target before proceeding. No activation of Workers or browser routes.

| Order | Existing target | Exact SQL file | Expected application objects |
|---|---|---|---|
| 1 | kindelora-reflect-member-staging | phase2a-staging-member.sql | 5 tables |
| 2 | kindelora-reflect-source-ref-staging | phase2a-staging-reference.sql | 1 table + 1 explicit index |
| 3 | kindelora-reflect-staging | phase2a-staging-vault.sql | 4 tables + 2 explicit indexes |

Verification query (read-only):
```sql
SELECT name, type, sql FROM sqlite_schema
WHERE name NOT LIKE 'sqlite_%' AND name <> '_cf_KV'
ORDER BY type, name;
```
Original checklist specifies expected inventory and row checks. Do not infer success from console acknowledgement alone. If a target is changed or nonempty, preflight is invalid. No real data, deployment, rule changes or future migrations authorized. Close the one-time exception after three verified schema installs.

## Reference and limitations
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/billing/manage/billable-usage/
- https://developers.cloudflare.com/pages/functions/bindings/
- https://developers.cloudflare.com/d1/best-practices/remote-development/

Cloudflare account administration remains unavailable to the current GitHub connector. TinyFish is metered and lacks available funding; do not top up or launch paid browser actions. No use of existing production credentials or unrelated workflow to circumvent authorization. This handoff is an operator checklist, not evidence that preflight passed or migrations executed. No new spend or production changes.
