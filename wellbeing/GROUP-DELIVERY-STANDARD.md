# Oppel Enterprises Group engineering delivery standard

Founder directive: 3 December 2026. Applies to every Group company Website and App, existing and future.

- Maximise each PR's meaningful, compatible scope before merge. Execute independent workstreams concurrently where safe. Include implementation, automated tests, deployment/rollback evidence and documentation where applicable. Do not use unrelated changes, line counts or skipped checks to inflate progress.
- Prioritise the largest safe coherent batch; isolate urgent hotfixes and risky or separately gated production operations. Never delay a ready critical fix solely to increase PR size.
- Continue until all approved requirements are complete, with Website/App parity, zero additional expenditure, security, privacy, legitimate content rights, payment protection and rollback maintained. Do not bypass existing authorization or release gates.
- After every verified merge, report previous and current total launch completion and percentage-point change. Base progress on a stable, explicit weighted milestone denominator, cite verification evidence and distinguish merged code, passing CI, staging and production. Credit only achieved gates; disclose scope changes and recalculate baseline transparently. 100% requires all approved requirements and production acceptance.
- Report remaining critical blockers, the next largest safe batch, and founder actions only when genuinely necessary. Never fabricate scores, test outcomes, costs or deployment results.

## KINDELORA combined Phase 1 + 2 initial launch baseline (100 points)

Assumption from the existing curated-launch register: initial six categories, minimum one accepted session per category; 60-session expansion is a separately tracked target. Do not represent initial coverage as completion of the expansion.

| Gate | Points available | Evidence at last merged PR #1146 |
|---|---:|---:|
| Isolated infrastructure | 15 | 15 — verified Preview and production bindings |
| Membership authentication and entitlement | 15 | 15 — run 47171194164 |
| Six-category hub and shared player implementation | 10 | 10 — existing member-hub and private-player; deployed device acceptance separate |
| Technically verified audio candidate | 12 (2/category) | 6 — BREATHE, RESET, SLEEP |
| Private Preview draft transfer | 12 (2/category) | 6 — run 47178356960 |
| Browser media playback and transport protection | 12 (2/category) | 6 — run 47183220845; loopback Chromium, synthetic membership |
| Final rights + quality acceptance | 12 (2/category; rights and documented quality acceptance mandatory) | 0 |
| Live isolated Website and installed App acceptance | 6 | 0 |
| Production package transfer, activation and regression acceptance | 6 | 0 |
| Total | 100 | **58/100** |

PR #1147's proposed technically verified nature recording adds 2 points after verified merge (60/100); its proposed transfer code is not evidence of a live transfer. Record nature transfer and additional category progress only after execution and evidence. No current final content acceptance credit. 60-session expansion: 4 categories have technically checked candidate audio including nature; 0/60 final approved recordings evidenced. This is a deliberately more conservative new baseline than earlier subjective engineering-only estimates; do not compare those percentages as equivalent.

## Founder acceptance clarification — 3 December 2026
Established recordings already published and used by reputable sources may qualify for source-based acceptance rather than repeat independent listening or per-recording founder approval. Record publisher and publication URL, evidence of established use, suitability, exact source identity, actual technical playback of the exact checksum, and absence of creative audio changes (format-only conversion permitted). Use acceptanceMethod `established-source` and the structured sourceAcceptance evidence; do not enter a fabricated listening score. Rights and attribution remain independent mandatory gates. Original or newly generated SEREN recordings do not qualify merely because their voice provider is reputable; retain listening-based acceptance for those recordings. This clarification does not auto-approve any current draft, imply reputable hosting alone establishes quality, or authorize production release. The fixed 100-point six-category launch denominator and gate weights are unchanged; credit the quality gate only when both applicable acceptance evidence and rights are complete.

## 4 December 2026 — verified progress and founder decision
Initial six-category scope remains 100 points. PR #1159 and run 47277547327 validated exact approved package (88/100). Founder-authorised technical acceptance applies to the five exact original SEREN masters, no individual listening or invented score; rights independently documented. Run 47279904893 proved 13-object approved Preview transfer, all six live exact digests, anonymous/free denial, PLUS access and 12/12 real browser playback checks. Recovery run 47281713288 succeeded: empty synthetic D1, exact 13 private objects retained, both flags inactive and exact active test deployment deleted after disabled replacement verification. Production unchanged. Gate 6 points remains indivisible until installed App proof. New installed-app test requires actual Chrome install, OS app registration, launch and standalone display-mode match, not a viewport or app-mode flag. It tests six real approved recordings in an isolated Linux desktop installed PWA; physical Android/iOS device installation remains untested. No new R2 writes, production or real member changes. 88/100 remains until installed App and cleanup verified; 94/100 then only if the installed desktop PWA satisfies the initial gate, with mobile installation limitation explicitly disclosed. Production approval, transfer and activation remain separate.
