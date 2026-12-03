# Combined Phase 1 + Phase 2 launch evidence — 2026-12-03

Scope remains all six categories on Website and installed App. This is a release evidence register, not a release approval. Initial coverage is one reviewed recording per category; the 60-session catalogue target is a separate expansion measure, not silently replaced.

| Category | Initial candidate | Verified evidence | Remaining |
|---|---|---|---|
| BREATHE | breathe-01, 120s | Private Preview R2, checksum, local Chromium desktop/mobile playback | Listening/rights acceptance; live Preview and installed App |
| RESET | reset-01, 120s | Same | Same |
| SLEEP | sleep-01, 300s | Same | Same |
| SOUNDSCAPES | soundscapes-01, Lake Ontario Waves, 287s | Recovered original acquisition artifact; original creator page public-domain dedication; exact MP3 SHA256 and full decode | Listening acceptance, private transfer, live tests |
| MEDITATE | Mindfulness of the Breath | Existing curated source lead | Original rights not established; fallback original draft needed if unsuitable |
| DAILY CALM | Learn to Relax | Existing curated source lead | Original rights not established; fallback original draft needed if unsuitable |

## Playback evidence
PR #1146 merged 66224aefe6e33f59fab4daf406525d0f749b1fdf. Run https://github.com/shaunoppel-byte/Kindelora-Platform/actions/runs/47183220845 succeeded: all three pinned private R2 objects recovered and checksum verified; 3/3 local delivery contracts passed with no skips; desktop and mobile viewport Chromium media clock, pause, seek, resume, stop passed for each of the three sessions. Real service worker origin transport interruption, 503 denial, recovery and empty private cache passed on both viewports. Test uses loopback origin and synthetic entitlements, not live Cloudflare browser or installed PWA. Production activation remains disabled.

## Nature recording source evidence
Recovered artifact 15723582110 from run 47113049704. Two candidates individually checked locally on 2026-12-03. Both full MP3 decode and exact acquisition SHA256 matched. No listening score claimed.

- Primary soundscapes-01: Lake Ontario Waves, creator Dsw4, source https://commons.wikimedia.org/wiki/File:Waves.ogg . Creator describes own field recordings from Lake Ontario, dedicated worldwide to public domain with unconditional use fallback where legally required. MP3 derivative SHA256 acb01230839cf3b452a13ac746fd684b2acb8b3ab05e753d300fdcf42f8f0525, 287.033469s, 6,889,473 bytes. Credit: Dsw4, Lake Ontario water sounds, Wikimedia Commons, public domain, converted to MP3. Original acquisition SHA256 8015cbcf2e8016ccdcaab103342cc53c105f2592e29c0fa754285c9b54bfaaba.
- Alternate soundscapes-02: Water on Rocks, creator Dsw4, source https://commons.wikimedia.org/wiki/File:Water_on_Rocks.ogg . Own field recording, CC BY 3.0, https://creativecommons.org/licenses/by/3.0/ . MP3 SHA256 bbf76c02f582163e6bce3088af0d401cb90e81cb601d225df62fedf87adc5bdd, 154.749388s, 3,714,655 bytes. Credit: Dsw4, Water on Rocks, Wikimedia Commons, CC BY 3.0, converted to MP3. Original acquisition SHA256 19471caa785507e53cf3df0b80d6cdfecf0271edda09790d334c35d408b11677. Prefer primary public-domain candidate for initial coverage; potential overlap with primary source and final listening require review before adding alternate.

No raw audio added to repository. The prior artifact remains draft and is not evidence of private R2 transfer. No new storage write or charge authorized by this register. Do not invent 9.5+ scores. Preserve registration, payments and customer records; no production flag until approval, actual live playback and release controls are met.
