# Wellbeing release runbook
The existing PLUS monthly and annual plans include all released categories. No billing changes are required.
## Before merge
Run all wellbeing and existing payment/auth regression suites. Verify the six category tiles and installed PWA on mobile and desktop. No quality score is inferred from technical audio metrics.
## Content
Keep original and mastered files outside the public Pages deployment. Record source URL, creator, license evidence, adaptation, SHA256, reviewer and actual listening score per recording. Obtain voice rights evidence separately for guided audio. Never set approved or commercialRightsVerified merely to pass a test.
## Private package
Place MP3s and release.json in a local private input directory. Each manifest entry requires id, title, duration, cues, sha256, source, creator, rightsEvidence, reviewer, listeningScore, approved and commercialRightsVerified. Run node wellbeing/prepare-release.mjs /private/input /private/new-output. Review upload-plan.json. It lists exact R2 keys, content types and required custom metadata. Evidence and upload plan are not public objects.
## Controlled release
Confirm private R2 binding WELLBEING_PRIVATE, no public bucket access, and verified member authentication. Keep KINDELORA_WELLBEING_RELEASE_APPROVED disabled during initial population. Preserve existing approved objects before any replacement. Upload audio and session objects first, catalogue last. Verify hashes and metadata. Do not run production writes without explicit release authorization. Test with verified PLUS, free and signed-out accounts; verify range requests, cache controls, logout, app lifecycle and network loss. Enable release only after acceptance.
## Rollback
Disable release flag first; restore prior catalogue and any replaced objects from private backups. Do not change payment, member data or subscription settings.
## Scope
Six mastered drafts are not equivalent to six approved recordings. Full target remains 60. External guided recordings and independent listening review remain outstanding.
