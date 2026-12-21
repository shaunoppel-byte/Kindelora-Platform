# REFLECT Phase 2A Pages preview

This PR does not grant access. The existing Pages functions use DB for members, sessions, trials and the journal. The journal foreign keys require members in the same database. The separate Worker stack is outside this test. Neither a Pages deployment nor a passing offline run proves native acceptance.

## Offline verification

Use Node 24 for node --test tests/reflect-phase2a.test.mjs. Run node ops/reflect-browser-integration.mjs with Playwright and Chromium installed. The existing CX browser job imports that journey. It intercepts browser requests in process, uses a fresh SQLite fixture per viewport and creates disposable synthetic accounts and exercises the actual login and logout handlers. Chromium must accept the server-issued cookie, keep it inaccessible to page scripts and clear it after logout. This does not test hosted login, production D1, an installed app or a real device.

## Guarded staging acceptance

Keep disabled until staging execution is authorized. Never set preview mode or create the permit table on production. Do not change Worker execution flags. Use only an isolated synthetic preview DB, a preview-only session secret and a reviewed immutable deployment. Verify the exact commit, D1 identity, synthetic-only membership, existing session and trial schemas, recovery point, capacity and rollback plan before any writes. Stop on identity mismatch or missing evidence.

1. Review the member-linked journal migration and ops/reflect-preview-permit.sql for the disposable preview DB. The latter creates an empty table. Confirm the preview has no payments or report bindings. The synthetic preview needs its own verified trial configuration for card-free acceptance.
2. Only in an approved preview set REFLECT_PREVIEW_MODE to synthetic-only. Record the resulting eight-hex deployment URL. Branch aliases are refused. Verify no access before a permit.
3. A single operator-issued row must match that exact HTTPS origin without a path, singleton 1, integer issued_ms and expires_ms in UTC epoch milliseconds, for at most one hour. Shorten the window where practical. Do not renew automatically. Verify a different deployment, missing session and wrong origin fail.
4. With synthetic accounts verify trial, setup, saved recovery, write, switch accounts, lock, reopen, end trial, read-only export and deletion. Check no plaintext or recovery code appears in requests, logs or storage. Verify rollback, physical installed app behaviour and privacy review separately.
5. Revoke the row first. Verify 403 on fresh journal requests to the same deployment and close test tabs. Remove preview mode, retire test sessions and clear synthetic data under the approved plan. Revocation cannot erase an already displayed page or downloaded copy. Revert the whole PR for code rollback. No production schema or entitlement change is required for rollback.

## Account enrollment and withdrawal

The permit alone grants no journal access. Before testing, verify that foreign keys are enforced and both preview tables and the unique window index exist. Use only disposable, verified member fixtures with lowercase IDs of 8–128 letters, digits, underscores or hyphens and matching ID@example.invalid addresses. Existing reserved QA prefixes remain excluded. Use the normal session and entitlement checks. No signup, verification or trial policy changes are included.

After separate authorization, enroll each approved fixture in reflect_preview_accounts using its exact member ID and all three values from the reviewed permit (origin, issue time and expiry). Never copy production accounts or browser cookies. Run ops/reflect-preview-check.sql only against the verified preview database. Require one active window, the expected account count in both enrolled and eligible_accounts, zero unexpected addresses and zero orphans. The clock check conservatively excludes the first and last second. Stop on query failure or mismatched counts. Compare the actual origin and revision separately. Counts do not certify database identity, login, membership or release readiness.

Remove an individual enrollment to withdraw it or delete the singleton permit to withdraw all. Verify the corresponding counts and fresh request denials. Delete before issuing a replacement window and enroll afresh. No automatic renewal. A request already authorized can finish. The browser locks on the next denied private request. Close all test tabs after withdrawal. Reverting to the previous handler removes the account check, so revoke the permit and disable preview mode before rollback.

## Release verification and evidence

Run both read-only queries on the identified synthetic preview DB before enrollment, during the session and after cleanup. The original reflect-preview-check.sql covers identity, time and orphan checks. The additional ops/reflect-release-check.sql reports counts for missing trial objects, sessions outside the current roster, remaining accounts, login limits, vaults, entries, trials and commercial data. A failed query is an unknown result. Do not store raw database rows in release evidence.

| Check | Evidence required |
| --- | --- |
| Empty environment | All residual counts zero. Check missing_trial_objects separately. |
| Existing trial | Use an enrolled disposable account with a verified trial fixture. Record login, read, write and logout independently of new claims. |
| New claim | Verify all dependencies and claims configuration plus a genuine approved trial start. Missing trial objects or disabled claims leave this unverified. Do not create simulated payment tables on hosted infrastructure. |
| Session isolation | A second account cannot open the first account’s entries. On withdrawal, a denied save clears the editor and leaves the prior revision intact. |
| Installed app | Record device, OS, install mode, reviewed revision and date. Create a synthetic entry, background the installed app, suspend and resume it, then test offline and reconnect. Before unlocking, verify that draft, recovery fields, entries, report and filters are empty. Check that re-opening requires recovery and only the saved revision returns. |
| Account closure | Close sessions, withdraw access, remove only the test records and compare residual counts with the baseline. Verify other members were unaffected. |
| Review | Record privacy, retention and recovery findings and the release decision separately. Never attach credentials, journal exports, recovery codes or unredacted logs. |

On 20 December 2026 the read-only hosted preview inventory showed no remaining test members, sessions, login limits, vaults, entries, permits, enrollments, trials, orders or subscriptions. Two new-claim dependencies were absent (plus_complimentary_grants and plus_trial_reservations). This observation predates this revision. Recheck after deployment. The hosted-shape regression uses isolated SQLite to model that distinction. Automated Chromium lifecycle control cannot attest to physical installation.

For rollback revert the client and its HTML asset version together, then revert the accompanying tests and operator checks as a unit. No database migration, service worker replacement, new entitlement or account is needed for this change.

## Card-free preview release check

The existing claim predicate checks prior grants and reservation history even though the card-free flow never creates either. The reviewed operator sources are ops/founder-plus-schema.sql and ops/plus-trial-schema.sql. The sandbox reservation file uses a different table and cannot satisfy this dependency. Neither schema runs on merge. No reservation, mandate, subscription or payment should be seeded.

1. Confirm the approved immutable revision, isolated preview DB, empty commercial inventory, recovery bookmark and separate preview secret. Stop if either dependency already has an incompatible definition. Compare its columns, constraints, foreign keys and triggers against the reviewed files. Counts alone cannot prove compatibility.
2. Under separate hosted change authority only, apply missing definitions in the isolated environment. Check both missing_trial_objects and missing_reservation_guards in ops/reflect-release-check.sql. Both must be zero. The four reservation triggers protect existing history. Do not remove them or insert historical reservations for a hosted test.
3. Keep REFLECT_PREVIEW_TRIAL_MODE absent by default. An approved isolated trial deployment requires synthetic-only for this setting and REFLECT_PREVIEW_MODE, the previously documented exact permit and roster, and the existing trial and release approvals. Never switch on global claims, change production settings or bypass a disabled release flag to run this check.
4. Confirm unavailable status before enrollment. On the approved hostname use a normal synthetic login and the complimentary pass form. Verify consent, one 168-hour period, journal access, early end, owner export and deletion, no restart or commercial writes. The preview requires same-origin browser fetch metadata. A missing header is a denial. Capture only aggregate results.
5. Revoke the permit, verify denied requests, remove temporary configuration, clear fixtures and compare counts. Revert the code as a unit if necessary. Database recovery is separate and must preserve all genuine historical data. Never drop populated tables or restore over concurrent changes.

The offline browser and workerd fixtures run the reviewed schema sources directly. Browser claim checks exclude the PWA bootstrap and use in-process handlers. Neither the fixtures nor a successful CI result authorizes hosted activation.

## Definition checks before hosted verification

Use Node 24 from the reviewed revision. Run `node ops/reflect-preview-plan.mjs --query` to print the read-only metadata query. After independently checking the isolated binding, run that query against the synthetic preview DB and pass just its JSON results array on standard input to `node ops/reflect-preview-plan.mjs`. The program has no Cloudflare credentials or network calls. It reads no member data and executes only the local, reviewed schema sources in disposable SQLite.

| Exit | Meaning | Operator action |
| --- | --- | --- |
| 0 | All 13 definitions match | Continue the other readiness checks. No activation is implied. |
| 2 | One or both dependency files are wholly absent | Review the named files, recovery point and staging authority before any application. Run the query again afterwards. |
| 1 | Ambiguous input, partial schema, unexpected object, changed definition or missing baseline | Stop. Confirm the binding and investigate differences without deleting or recreating existing records. |

The inventory covers grants, reservation history, the complimentary trial and preview permission objects. It excludes SQLite automatic indexes with no SQL text. Compare the full definition after line-ending and outer whitespace normalization. Even a harmless formatting change inside a statement can require review. The runtime preview claim guard denies unavailable or different definitions. A matching definition cannot prove that the environment, user, active window, trial flags or browser are approved. Keep both count checks and verify the journal tables independently.

Review changes to the four source files before regenerating the reference with `node ops/reflect-schema-reference.mjs`. Compare its output against functions/_lib/reflect-schema-reference.mjs. Never generate the trusted reference from remote database contents.

The Chromium test serves only the trial form, local assets and synthetic responses on an ephemeral loopback port. It measures browser-generated fetch metadata without interception. The separate in-process Pages test reuses that measurement only if interception omitted the header and the initiating frame matches the same-origin trial page. Neither test is a hosted login or physical-device test.

Rollback requires reverting the guard and its reference, operator scripts, tests and documentation as one change. Disable the preview switches and revoke any test window first. This change performs no hosted migration and needs no data rollback.

### Prepare the missing preview dependencies as one atomic batch

From the reviewed checkout on Node 24, run `node ops/reflect-preview-batch.mjs < evidence.json` offline. Keep input and output outside the repository. Use a JSON object containing the following fields from a fresh authenticated Pages project and D1 read.

- `environment` must be `preview` and `database` must be `kindelora-wellbeing-preview`.
- `uuid` is the preview DB binding ID. Supply every production D1 binding ID in `productionIds` as a nonempty array of lowercase UUIDs.
- `rows` is the array returned by the metadata query above. Exclude member rows, credentials, recovery bookmarks and tokens.

The command compares the supplied ID with the pinned digest and checks for production overlap. It cannot authenticate the evidence or the eventual destination. A nonzero exit means stop. An empty statements array means no migration. For both missing files expect ten statements including a transient constraint table, two assertions and cleanup. Only reviewed local definitions supply DDL. Assertions require byte-exact SQLite definitions and empty core and dependency tables. Recheck all counts separately even on an empty plan.

Hosted execution requires separate authorization. Before any application verify the current deployment, account, binding digest and production separation directly, keep preview switches disabled, confirm zero counts and record a fresh recovery bookmark privately. Use only an approved runner bound to that verified preview database. Prepare each SQL string, bind its ordered params when present and submit the entire array in one D1Database.batch call. Never paste individual statements into a console. SQL cannot check the Cloudflare account or database ID.

After success require all 13 matching definitions, zero counts, no remaining reflect_preview_schema_guard and an empty regenerated batch. On error leave switches off, compare the inventory with the preflight and investigate any mismatch before retry. Never drop existing objects to force a match. A committed migration needs a separately authorized preview recovery decision using the recorded bookmark. Reverting the operator code alone leaves hosted state unchanged.

### Two-account hosted rehearsal

Use the offline window tool only after separate staging authorization. It generates batches without contacting Cloudflare or issuing credentials. It adds no endpoint. Prepare two disposable verified accounts on the isolated preview only, using separate synthetic credentials. Do not use founder, trial customer or production credentials. Confirm that both accounts may be permanently disabled after the rehearsal.

Start with fresh identity and inventory evidence from the batch procedure above. Require all 13 definitions. Add these fields to the private JSON outside the checkout.

- `origin` is the immutable HTTPS deployment origin with eight lowercase hexadecimal characters before .kindelora.pages.dev. Compare it directly with the authenticated Pages deployment record.
- `commit` is that deployment's full lowercase Git revision. Independently obtain `approvedCommit` from the release decision. Equality alone cannot authenticate either value.
- `memberIds` contains two distinct preview- IDs, each followed by 8–48 lowercase letters, digits or hyphens. Require the exact ID@example.invalid address for each.
- `issued` and `expires` are UTC epoch milliseconds. Use a whole-second start and a duration of 1–15 minutes. The database accepts submission in the first 30 seconds only.

Run `node ops/reflect-preview-window.mjs < evidence.json`. Confirm the active deployment, recovery point, DB binding, absence of production overlap and preview-only switches again. Save the exact close batch privately before opening. Submit open as one parameterized D1 batch, with no other accounts, sessions, login limits, journal data, trials or commercial history present. Never retry by extending an existing permit. Allow two seconds for the audit clock, then require one window, two eligible enrollments and zero anomalies in both audit queries. Verify the exact origin separately. Exercise login, isolation, consent, journal recovery, export, deletion and logout on the approved deployment.

Submit close as one batch even after expiry or a failed test. It disables the two matching disposable identities, clears their sessions and withdraws the exact permit with cascading roster removal. It leaves journal and trial records untouched. Expiry alone does not retire accounts. Verify zero sessions, permits and enrollments, both identities disabled, fresh request denial and no unrelated writes. A stale close may affect zero rows. If withdrawal fails, disable preview switches immediately and reconcile the current permit and sessions before continuing. Clear remaining synthetic data separately under the approved cleanup plan. Withdraw access before reverting the tool and tests. No production rollback is required.

### Return from another app and final device record

On 21 December 2026 the isolated hosted rehearsal of #1491 confirmed two trial starts, successful private reads, account separation, read-only recovery after early cancellation, export content without the recovery key, vault deletion and a denied read after withdrawal. All synthetic activity counts returned to zero. This is the server baseline. Repeat the affected client checks on the candidate revision. A normal app switch may never emit a freeze event.

| Physical check | Pass condition |
| --- | --- |
| Start from the installed icon | Confirm standalone display and the approved isolated origin. Use a disposable account. Never use customer data. |
| Switch apps with a report open | Check the task switcher for a readable snapshot. Return without freezing. A fresh access check precedes recovery. No report, selection, search, date range or draft is restored. Record an exposed OS snapshot as a failure. |
| Suspend during setup | Both recovery fields and the displayed code disappear. A failed access check offers retry without showing setup or unlock controls. |
| Lose connectivity while writing | Save one entry first. Add a distinct unsaved draft. Disconnect and return. Private controls stay hidden offline. Reconnect, unlock again and verify only the saved revision returns. |
| Revoke while hidden | Withdraw the test account, then resume. Confirm denial and empty private fields. Recheck logout and close all test tabs. |
| Review local copies | Confirm only an explicitly requested export contains the synthetic entry and excludes the recovery code. Remove test downloads and any test copies from the device. |

Record revision, date, phone model, OS and browser versions, install mode and one pass, fail or untested result per row. Exclude device identifiers, screenshots of private screens, account details, entry text and codes. Record browser storage, database deletion, backup retention, recovery limitations and outstanding findings separately. Clearing the page cannot guarantee removal of OS snapshots, keyboard history or user downloads. A zero live row count does not establish backup expiry.

Keep activation pending until physical results, privacy findings and the founder decision are recorded. Roll back this change by reverting the journal HTML and JavaScript together with their tests. Revoke any test window before rollback.

### Vault inventory and retention review, 21 December 2026

Check the actual Pages member DB binding for each environment independently. The trial audit does not verify the journal schema. Run `node ops/reflect-vault-inventory.mjs --query` and submit the printed read-only statement to the verified binding. Require a successful response. Pipe only the ordered results array to `node ops/reflect-vault-inventory.mjs`. Never substitute an empty array for an error.

- Exit 0 (exact) verifies both table definitions and the explicit index against the reviewed migration. It does not verify permissions, foreign-key enforcement, capacity or account eligibility.
- Exit 2 (absent) blocks release. Confirm the destination and obtain separate approval for any production migration.
- Exit 1 (stop) requires investigation of missing, changed or extra objects. Do not repair drift by deleting data.

At merge 72dc7c75 the isolated preview matched all three objects. The production member binding had none. A recovery bookmark was available. Before any schema change recheck the exact deployment, binding separation, release authority, capacity and recovery point. Production schema creation can make these routes operational for entitled members. Treat it as a release decision. Reverting disclosure copy will not reverse a database change.

The live deletion handler checks ownership and the confirmed vault snapshot and removes entries and vault together. Member deletion uses cascading foreign keys. A trial ending leaves saved entries intact. Exported files remain under the member's control. Review Cloudflare D1 Time Travel for the current plan at https://developers.cloudflare.com/d1/reference/time-travel/ and record the applicable recovery window separately from any manual exports. Before restoring service from a backup, reconcile deletions made after the restore point. Document restore responsibilities, log and export retention, physical-device results and founder sign-off before activation. No retention or compliance approval is inferred from this inventory.

### Production migration without public activation

Leave REFLECT_JOURNAL_RELEASE_APPROVED absent on production and preview. Only the exact string `true` on the production deployment enables the production origin check. All existing session, entitlement and ownership checks still apply. The independent preview permit and roster are unchanged.

Before applying the approved additive migration, verify the reviewed gate is deployed on the canonical origin with the variable absent. Confirm a same-origin private read is denied with 403 and no-store. Check the target binding, verified recovery point, capacity, member foreign key and empty journal inventory again. Stop on drift. Apply the two tables and one index in one D1 batch. Require exact metadata after application, foreign keys enabled, zero journal rows and continued denial. Do not grant access as a migration test.

Record physical-device results and privacy and retention decisions before seeking the separate activation decision. To close access after a later activation, remove the variable, redeploy the gated revision and verify denial again. Existing downloads cannot be recalled. After migration never roll back to a revision without the gate. Keep the gate in any corrective deployment and preserve member data. Before migration the PR can be reverted as a unit while the schema is absent.
