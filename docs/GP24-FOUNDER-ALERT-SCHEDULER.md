# GP-24 founder alert scheduler — controlled activation
Reference #1400 and Group #61. Source, queue, checkpoint and scheduler are isolated from checkout, registration, subscription and PayFast callbacks. All configuration is server-only.

## Staged proof (no email)
- Confirm actual production Pages revision and DB identity. Apply additive `ops/founder-subscriber-alerts-schema.sql` and `ops/founder-alert-checkpoint-schema.sql` only after operator review, backup and staging regression. No migrations are executed by this branch.
- Seed three independent source checkpoints (initial, conversion, trial) with an explicitly approved UTC cutover and identical next_ms/updated_ms. No default, invented or retrospective customer alert.
- Keep FOUNDER_ALERT_SCHEDULER_RELEASE_APPROVED, FOUNDER_ALERT_RUNNER_ENABLED, FOUNDER_ALERTS_ENABLED and KIN_FOUNDER_ALERT_RELEASE_APPROVED false/unset. Manually dispatch the reviewed default-branch scheduler for a signed, read-only probe; it must prove exact workflow identity and current route revision, with enabled=false.
- Do not use a trial recovery token, push token, PR token, caller-provided dates or recipient. No credential sharing.

## Company-specific email and capacity
- Verify actual KINDELORA-owned Gmail inbox with founder; do not assume any previously suggested address exists. Confirm a legitimately authorised company-specific sender with transport (Gmail inbox can receive Resend mail; Gmail From identity cannot be spoofed through Resend). Configure FOUNDER_ALERT_TO, FOUNDER_ALERT_FROM and provider key privately. No central or other business fallback.
- Verify owner member ID and explicit internal/test exclusions; FOUNDER_ALERT_OWNER_MEMBER_ID and FOUNDER_ALERT_EXCLUDED_MEMBER_IDS_JSON are private. Set FOUNDER_ALERT_BRAND=KIN only for reference deployment.
- Confirm existing provider free quota including shared registration usage, no paid overage, and allowed GitHub/Cloudflare capacity before any scheduled run. The proposed 15-minute cadence is best effort, not guaranteed instant; at most one outbox lease per cycle. Monitor backlog and adjust only within approved free capacity.
- A separately controlled, clearly labelled test must prove actual inbox arrival and correct company sender before setting FOUNDER_ALERT_EMAIL_IDENTITY_VERIFIED, FOUNDER_ALERTS_FREE_QUOTA_VERIFIED, FOUNDER_ALERTS_DAILY_LIMIT or enabling automatic delivery. Provider acknowledgement alone is not delivery proof.

## Release and remaining risks
- Full exact-head CI and security review; verify real D1 query/lease/CAS behavior, source coverage, deduplication, retry, and reconciliation. Staged fixture tests are not production proof.
- Current scan overlap is one hour. Reconciliations arriving later need controlled backfill; eligibility depends on current persisted evidence. A review queue or exhausted retry requires explicit reconciliation. No guarantee of lossless late-event recovery yet.
- Only after explicit production acceptance, set the relevant runner, transport and release approvals, including KIN_FOUNDER_ALERT_FREE_CAPACITY_APPROVED, and verify authenticated live cycle without creating a real charge. Observe actual event receipt and inbox delivery. Rollback: disable runner and release flags, keep ledger/outbox/checkpoint evidence, never roll back customer payment or membership to undo an alert.

## Historical reconciliation (separate release gate)
- Apply reviewed additive ops/founder-alert-replay-schema.sql; seed three replay checkpoints using exactly the approved normal cutover. Initial next_ms and horizon_ms can both equal cutover_ms, generation=0, updated_ms=current verified UTC milliseconds. Do not initialize silently.
- When FOUNDER_ALERT_HISTORY_REPLAY_ENABLED=true the authenticated cycle revisits one historical day per source per cycle, using a fixed horizon from the normal scan checkpoint. After reaching that horizon, begin another generation from the original cutover. This recovers eligible late commits even after the one-hour normal overlap. No provider request in replay; identical event keys deduplicate with the main queue.
- Replay failure retains the source checkpoint and marks cycle unhealthy. Monitor lag, volume (500 events per source per window), repeated sweep length, unavailable sources and free capacity before activation. Long histories may require separately approved bounded pagination or archive reconciliation; current status filters can exclude refunded/expired/disabled memberships and cannot establish every historical acquisition. No promise of lossless coverage or guaranteed delivery latency. Never widen eligibility or backfill pre-cutover automatically.
