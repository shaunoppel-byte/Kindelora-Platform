# REFLECT international premium benchmark — 10 December 2026
Founder direction: benchmark against leading specialist offerings, deliver original KINDELORA experiences, no copying assets/brand/content. Supplements #1409; does not replace P0 checkout/privacy or approved release gates. Public vendor descriptions, not independently tested comparative scores.
## Sources
- Day One: https://dayoneapp.com/plans/ ; https://dayoneapp.com/Gold/ ; https://dayoneapp.com/shared-journals/ — multiple journals, rich media, search, memory rediscovery, encryption, print and optional guidance.
- Rosebud: https://www.rosebud.app/ ; https://help.rosebud.app/tools-for-growth/voice-journaling — voice, longitudinal reflection, weekly reports.
- Journey: https://journey.cloud/ ; https://journey.cloud/membership — calendar, throwback, cross-platform, export and coaching.
- Stoic: https://www.getstoic.com/features ; https://www.getstoic.com/premium — rituals, templates, trends, optional prompts.
- Daylio: https://daylio.net/ — quick mood/activity check-ins and periodic statistics.
- Reflectly: https://apps.apple.com/us/app/reflectly-journal-ai-diary/id1241229134 — mood and optional guidance.
- Apple Journal: https://apps.apple.com/us/app/journal/id6447391597 — simple multi-media capture, journaling goals, search, export, wellbeing.
## Expanded delivery backlog
| ID | Priority | Experience | Acceptance / dependencies |
|---|---|---|---|
| R01 | P0 | Trust & ownership | reviewed end-to-end encryption, member-held recovery, device lock, authenticated access, offline encrypted draft, sync/conflict resolution, deletion/export after cancellation, quota/PIIA, independent review |
| R02 | P1 | My Personal Journal | rich-text-safe editor, headings/lists, no compulsory prompts, multiple named encrypted collections, tags, favorites, full text search on unlocked device, calendar, timeline, accessible mobile/PWA parity |
| R03 | P1 | My Voice | local dictation, exact transcript playback, edit/read/approve/save, supported languages and accessible fallback, no silent remote fallback, no active-driving interactions |
| R04 | P1 | My Growth | weekly, monthly, quarterly and annual local activity summaries, chosen entries, exact review, member editing and consent; no fabricated emotional scores |
| R05 | P1 | My Memories | opt-in On This Day, favorite highlights, life milestones, gratitude and small wins, no sensitive lock-screen previews |
| R06 | P1 | My Rituals | optional morning/evening, gratitude, reflection templates, customizable gentle reminders, no streak guilt |
| R07 | P1 | My Life Story | printable PDF, plaintext/structured portable export, curated chapters and annual keepsake books; explicit share/export warning, no automatic recipient disclosure |
| R08 | P2 | Mood & activity | two-tap check-ins, member-defined labels, nonclinical trends, optional goals, private self-reported data only |
| R09 | P2 | Media memories | opt-in photos/drawings/files, metadata removal, encryption and quotas; original recordings only under separate approved retention choice |
| R10 | P2 | Private continuity | reviewed import, opt-in reminders, secure export and deletion, cross-device continuity; no automatic migration of legacy plaintext note |
| R11 | P3 | Optional intelligence | member-selected contextual insights and prompts, separate informed consent, explicit data boundary and free-quota validation; default off; no diagnosis or advice beyond scope |
| R12 | P3 | Shared collections | separate reviewed multi-party key and recipient threat model, invite/revoke/access controls, not automatic sharing; defer until independent review |
## Commercial/CX
Proposed feature family names: My Personal Journal, My Voice, My Memories, My Growth, My Life Story, My Rituals. Keep existing PLUS pricing and seven-day trial logic unchanged. Public preview must use synthetic examples; offer no misleading live functionality. Privacy is baseline, not a premium paywall for access/export/delete. Additive capability decisions and prioritization require fit with existing approved #1409. No paid services, new subscriptions, storage or AI spend. Media/sync volume contingent on capacity checks. No external provider disclosures by default. Target premium CX via actual rendered device/accessibility tests, not invented scores. Separate isolated branch only while #1389 remains open. 
## This batch
Pure local projection candidates: calendar week (Monday start), month, quarter, year, explicitly selected approved entry counts and active days; private memory search, favorites, tags, collection, On This Day (prior years only). Synthetic data only. Metadata schema (favorite/collection/tags) is not integrated into encrypted payload. Search uses literal normalized match, no external index; result IDs/date/version only. No UI, PDF, actual storage, report-approval integration, reminders, shared journals or media upload. 36 synthetic test cases (18+18) in JS runtime, not actual browser/Node CI. Run node --test ops/reflect-period-insights.test.mjs ops/reflect-memory-discovery.test.mjs.