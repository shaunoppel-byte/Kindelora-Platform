# Perfect 10 — deployment acceptance (Issue #1348)

Previous editorial source assessment: 7.5/10 across eight dimensions. Not measured live; never report deltas against that subjective baseline using smoke checks. Keep separate operational evidence and CX evaluation.

For every production deployment record commit, deployment URL/time, tests, comparable previous/current results and blockers. The read-only workflow samples seven source documents and three anonymous safety endpoints after main pushes and supported successful production deployment events. For HTML the sample distinguishes byte-exact from source-equivalent: the only accepted difference is one strictly allowlisted Cloudflare Web Analytics script (with optional documented comment wrapper) inserted immediately before the original closing body, with all original source characters unchanged. Unknown attributes, additional scripts, inline code, changed source, invalid config and non-200 responses fail. This is not exact wire-byte identity or a security audit of the external analytics script. Cloudflare documents automatic insertion at https://developers.cloudflare.com/pages/how-to/web-analytics/ and the wrapper at https://developers.cloudflare.com/api/typescript/resources/rum/subresources/site_info/methods/create/. A matching sample does not establish exact full deployed revision; dashboard deployment ID must be confirmed. Main push is a fallback, not proof deployment occurred. A failed sample may reflect deployment lag or HTML transformations, investigate before attributing to product defects. No paid tooling.

Full 10-point rubric: ten dimensions, each worth one point, assessed against explicit evidence; do not score untested dimensions as zero or pass; report coverage and no overall score when evidence incomplete.
1. Emotional brand and visual quality: actual screens, independent human review.
2. Navigation: guest/free/PLUS task success, clear paths, no broken routes.
3. Functionality: all advertised features exercised, critical tests pass.
4. Personalisation: opt-in, accurate profile, consistent access and saved preferences.
5. Content quality: rights, editorial review, accurate metadata, all released playback.
6. Engagement: first-value and repeat-use evidence, respectful reminders.
7. Commerce: price, tax, currency, no-charge handoff, genuine payment/renewal/cancellation evidence, zero critical defects.
8. Accessibility: WCAG 2.2 AA manual and automated evaluation.
9. Performance: LCP <=2.5s, INP <=200ms, CLS <=0.1 p75 field where data sufficient; lab Lighthouse >=95 target separately.
10. Installed app parity: real installed PWA and mobile/desktop acceptance, cache and update, audio and offline safeguards.

Each dimension scored using same evidence and documented reviewer, not arbitrary decimals. Critical security, privacy, payment or broken journey blocks Perfect 10 regardless of averages. Report deployment coverage, unresolved dependencies and verified progress after every merge; no fabricated production or customer rating. Zero additional expenditure, protect registration/payment code.

Additional runtime sample: separately check byte-exact public JavaScript for the sanctuary, member hub/discovery and player/comfort modules. Keep the original 10-check denominator for comparability; runtime coverage is a separate gate. A strict insertion rejection records only fixed reason codes, allowlisted attribute names, booleans and token-format categories, never raw page text, tokens or unknown attribute names. No unknown transformation is accepted. Actual authenticated feature behavior still requires direct acceptance.

8 Dec evidence correction: published real Cloudflare Pages examples show identical `<!-- Cloudflare Pages Analytics -->` comments before and after the beacon (https://astro.p4ni.com/blog/cloudflare-html-injection-csp/). A synthetic 32-hex token, defer, exact beacon URL and paired comments reproduce the observed 214-byte length. Permit only this additional exact paired wrapper; all existing strict attribute, config and full-original-source comparisons remain. This is a hypothesis until production passes; not a claim about the live token or full deployment.

Expanded source coverage: nine additional checks independently compare Kindness Studio, listening collections and player shells plus six new or changed frontend modules. Preserve historical 10-check and five-runtime-module denominators. Each new feature sample must pass; public HTML and code equality still do not test authenticated access, rendering, sharing or actual audio playback. No browser data, customer records or payments are touched.

PWA revision coverage: four separate source checks for service worker, manifest, offline fallback and retry script. Existing 10/5/9 denominators unchanged. Service worker v35 explicitly includes additive Wellbeing modules and extensionless forms in its network-only classification; offline navigation still returns generic 503, not protected or stale home HTML. Existing payment/API passthrough preserved. Real installed device testing remains necessary; source checks are not installed-app parity.
