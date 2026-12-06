# Group trial launch – hosted sandbox acceptance and production gate

This change enables an owner-only *candidate* hosted sandbox journey. It is not a public subscription release. Do not apply sandbox SQL to production, enable real charging, change current registration/checkout flags, or use real cards.

## Before opening the sandbox
1. Exact-head green CI, review, merge and verify the actual deployed commit.
2. Independently verify the physical sandbox D1 database identity, not merely distinct JS binding objects. Verify that it is not the live DB, and create a recoverable backup before applying the existing reservation, provider evidence and hosted sandbox SQL in that order. No automatic migration or credential exposure.
3. Reuse verified sandbox merchant credentials and source allowlist. Confirm sandbox merchant identity differs from live. Reuse the existing trusted FX configuration. Provision a separate cryptographically random 32-byte vault secret, stored only in secret configuration, never Git or logs. Verify access owner and existing authentication without changing registration. Set the isolated DB identity verification flag only after physical verification.
4. Only then enable PAYFAST_TRIAL_SANDBOX_HOSTED_ENABLED, PAYFAST_TRIAL_SANDBOX_RESERVATION_ENABLED, PAYFAST_TRIAL_SANDBOX_ITN_ENABLED and PAYFAST_SANDBOX_ISOLATED_DB_ENABLED for the isolated QA flow. The owner API and page do not expose customer enrolment. Existing live flags are unchanged.

## Acceptance matrix
- Open /trial-sandbox-qa.html as the authenticated Finance owner. Verify anonymous/other members cannot use the API.
- For each plan, generate a fresh quote, explicitly accept the exact zero initial amount and full recurring quote, and open the fixed PayFast SANDBOX form with official test card details. Record only redacted result/reference, not credentials.
- Confirm authenticated zero-amount ITN, encrypted token capture, correct frequency, full amount, indefinite cycles and first charge calendar date. Confirm provider activation timing versus the required seven full days, including date-only scheduling and delayed callback. A returned browser is not proof.
- Use cancellation and independently fetch the provider state. Clean up every test mandate, including failed, late or duplicate attempts. A pending request, missing token, cancellation acknowledgment without independently verified state, or an unexpected receipt is not a pass. Review provider dashboard if an authenticated conflicting token is observed.
- Test on website and installed PWA. Verify current immediate checkout and registration unchanged. No real charge, no synthetic event in Finance totals.

## Release blockers not waived
The owner sandbox uses explicitly labeled synthetic notice evidence. Production needs verified electronic agreement, advance reminder and easy online cancellation. PayFast requires a reminder with cancellation link at least seven days before first post-trial billing. Seven full days from verified activation must never be shortened; do not activate an offer with unverified cutoff or notification timing. A date-only provider schedule may require an explicit disclosed interval between trial expiry and billing. The current candidate does not grant paid or trial entitlements, settle real conversions, deliver reminders, or enable public enrollment.

Only after real hosted sandbox acceptance, correct timing, verified mail and cancellation, atomic commercial lifecycle/first payment and entitlement integration, and authorised production QA may public trial release be considered. Apply the same verified contract separately to VELORA, KINDRA and Study Maven, using each company's own merchant, plan prices, source and website/app acceptance. Do not use another company's metrics. SOLELAB remains policy-only for future recurring services. Finance KPI UI must show unavailable until verified sources connect. No new paid service.

References: https://developers.payfast.co.za/api ; https://developers.payfast.co.za/docs ; https://support.payfast.help/portal/en/kb/articles/can-i-offer-free-trials-and-introductory-promotions-as-part-of-an-ongoing-subscription-service-20-9-2022
