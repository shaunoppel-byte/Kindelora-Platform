# GP-27 Perfect 10 homepage and navigation — Reference website and PWA

17 December 2026 | Source baseline: `5652b2700eb17242888841eb95c46788ccdb4c0f` | [Local delivery issue #1434](https://github.com/shaunoppel-byte/Kindelora-Platform/issues/1434) | [Group GP-27 #67](https://github.com/shaunoppel-byte/oppel-enterprises-site/issues/67)

## Source-led gap and design direction
PR #1433 production commit 5652b2700eb17242888841eb95c46788ccdb4c0f verified live guest homepage/PLUS, 101 pre-merge checks and isolated multiwidth guest/member synthetic QA. Carry GP-27 into local policy, audit all remaining app surfaces and real installed app/auth state; preserve verified entitlement and trial/provider commercial gates. Do not represent private REFLECT or live trial as released.

Candidate destinations above are design hypotheses, not claims that target routes or entitlements exist. Confirm exact live route inventory and accessible labels before implementation. Never copy KINDELORA product labels or imagery.

## Implementation and release checklist
- [ ] Inventory public and authorised/private homepage/primary routes, PWA start URL, desktop/mobile and applicable native app, current navigation, existing contextual/account/legal actions; cross-check verified availability and protected paths.
- [ ] Capture baseline screenshots, homepage height and first CTA/benefit visibility; map existing links and useful content, guest and member states where applicable.
- [ ] Design compact humanised benefit-led homepage, early verified value and clear task-specific CTA, move detailed information into direct pages or accessible disclosures. Preserve essential disclosures and functional links; record justified exceptions.
- [ ] Implement one compact labelled one-row mobile dock (typically 3–5 real destinations) or justified compact menu; retain desktop navigation and contextual/legal/account reachability; 44px targets, visible focus/current state, safe area/footer and no overflow.
- [ ] Compare before/after rendered length, route coverage, actual task completion, keyboard/reflow, contrast, imagery, performance and error/empty/offline states at 320/360/390/393/412/430/768/1440; test real applicable mobile, desktop and installed PWA/native. Synthetic QA is not installed-device evidence.
- [ ] Full applicable exact-head CI, review and existing commercial/security gates, zero additional cost, normal deploy and live verify; explicitly track score evidence and limitations. Do not close based on source or policy alone.

## Evidence status
- Canonical rule and this local adoption plan: proposed in this policy PR; actual merge tracked separately.
- Site/app redesign: reference #1433 deployed (guest web smoke confirmed); remaining route and authenticated/installed-app acceptance still pending.
- No payment, user data, infrastructure, pricing, activation, registered-account eligibility or sensitive permissions changed by this document.
