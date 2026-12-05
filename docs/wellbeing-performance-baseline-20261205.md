# Wellbeing image optimisation baseline — 5 December 2026

The five original scenic PNG files currently referenced by the Wellbeing homepage, member sanctuary and player were measured using their repository blob bytes:

| Asset | Bytes |
| --- | ---: |
| Lavender Lake Sunrise Serenity-5.png | 2,656,787 |
| Lavender Sunrise Over a Mountain Lake-1.png | 2,537,811 |
| Moonlit Alpine Lake Reflection-2.png | 2,202,958 |
| Sunlit Forest Path Through Verdant Woods-3.png | 3,002,737 |
| Ethereal Lotus at Sunset-4.png | 2,041,323 |
| Total | 12,441,616 |

This is unique source asset weight, not measured page transfer, mobile load time or Core Web Vitals. Lazy loading and cache reuse affect actual transfers.

The opt-in local build helper `scripts/prepare-wellbeing-images.py` generates 720, 1200 and 1648 pixel WebP variants at quality 88 with originals untouched and verifies dimensions and byte reduction. It requires a local environment with Pillow and WebP support; it does not run in production, use a paid service, or publish any files. Generated derivatives and visual acceptance are prerequisites to replacing references. No compressed variants have been committed in this PR. Measure mobile/desktop LCP, INP and CLS before and after deployment; retain PNG fallbacks and verify no image quality regressions. Do not assign a CX score from byte reduction alone.

The PWA reliability changes are separately functional: manifest maskable icon and shortcuts, versioned cache, network-first navigation, generic HTTP 503 offline fallback, protected route handling.
