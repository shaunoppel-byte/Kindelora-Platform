# Official seven – release decision record

Acquisition run 47639740063 (PR 1233, 92/92) recovered all seven official public RSS enclosures. Exact file, duration and source pins are recorded in official-dvids-technical-evidence.json. All seven passed full decode; none is approved for publication.

## Suitability

- BREATHE: Breath Awareness Meditation by Dr. Weits (33 quiet events); Mindful Breath Practice (19); Basic Breathing Meditation by Dr. Zlotnik (peak 0 dBFS); Guided Meditation with Focus on Breathing (27 quiet events, peak 0 dBFS).
- SLEEP: Mountain Cabin Guided Relaxation (peak -0.4 dBFS); Progressive Muscle Relaxation (no extended quiet events). Publisher describes the latter as beginner relaxation, not specifically a sleep intervention. Label honestly; do not make sleep or treatment guarantees.
- RESET: Questions For Relaxation (46 quiet events, peak 0 dBFS).
- Quiet events can be appropriate meditation pauses; a 0 dBFS measurement is a clipping risk, not proof of audible clipping. The new objective analysis measures integrated loudness, true peak, quiet durations and sample peak counts. No listening score is inferred.
- Content suitability still requires confirmation of the original presentation, narration, pauses, general-audience context and any embedded third-party material. Do not remove intros, change narration, normalize or otherwise creatively modify these source recordings.
- The previous exact CC0 breathing original remains on hold: -41.7 LUFS; no remux approved.

## Rights evidence

Reviewed 2026-12-06:
- https://api.dvidshub.net/docs/copyright states that media is public domain unless otherwise indicated, prohibits implied endorsement and requests credit.
- https://www.dvidshub.net/about/faq explains that DVIDS includes royalty-free licensed third-party content as well as government works.
- https://www.dvidshub.net/about/copyright explains the visual-information rules including non-endorsement, third-party and publicity rights and US copyright status. Its visual-information commercial-use authorization should not be assumed to provide a global licence for these audio recordings.
- Individual episode pages are marked public domain and the exact filenames matched the official feed. In particular https://www.dvidshub.net/audio/69603/military-meditation-coach-guided-meditation-with-focus-breathing names Timothy Hoyt and DOD_109062344.mp3; https://www.dvidshub.net/audio/69600/military-meditation-coach-progressive-muscle-relaxation names Rebecka Cooperman and DOD_109062143.mp3.
- Proposed credit: Courtesy Audio, Defense Health Agency, via DVIDS; link each individual source. No claim of affiliation or endorsement. Record required disclaimer as part of permission and product-label review.
- Outstanding: verify worldwide commercial subscription redistribution, presenter/third-party rights and any required attribution/disclaimer. The above evidence is stronger than general public-feed availability but not a worldwide legal opinion. No permission request was sent. No automatic release rights are asserted.

## Gate

New isolated browser QA is pending; both desktop and mobile viewport use synthetic entitlements. The original six-candidate harness remains supported and runs its existing regression workflow. The 12 live catalogue entries are unchanged. No production resource access or writes. Before any next release, confirm the applicable rights and suitability, verify source and exact playback, and use the established additive release and zero-cost headroom gate.
