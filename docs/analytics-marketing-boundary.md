# Analytics release boundary

The current homepage contains private reflections, emotional check-ins and wellbeing interactions. Do not load a third-party analytics script in that document, even with consent. Hash navigation does not isolate scripts from the DOM.

Use a separate marketing-only document with no private content, account widgets, payment forms or wellbeing controls. Keep the existing homepage and installed app experience unchanged. Marketing analytics must remain disabled until the separate document, explicit consent, scoped CSP and network inspection are verified. Do not broaden the existing homepage allowlist or enable the runtime in analytics-preferences.mjs.

Acceptance: no Google requests on homepage, private routes or installed app wellbeing screens; no requests before consent or after withdrawal; no query, fragment, referrer, account identifier or sensitive event transmitted. Test fresh and returning sessions, cross-tab withdrawal, offline and back/forward navigation. Use aggregate Cloudflare traffic independently; never label missing GA data zero. Finance reporting requires separately authorized read-only access. No payment or database changes.
