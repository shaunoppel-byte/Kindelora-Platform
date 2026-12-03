# Private Wellbeing release
Keep draft audio outside public Pages assets. Require independent listening score >=9.5, documented rights for narration and ambience, and verified SHA256 for each session. Run node wellbeing/prepare-release.mjs INPUT NEW_OUTPUT only after approval. Review upload-plan.json; upload audio with required custom metadata and sessions before catalogue. Preserve existing objects and catalogue before replacements. Keep the production release flag disabled until isolated staging PLUS, free and signed-out browser/PWA tests pass. Production writes and release activation require separate authorization. Rollback: disable release flag, restore previous objects and catalogue. Never alter payment or member data. Evidence and upload plans must remain private. No draft is approved by this runbook.

Local prerequisites: Node.js, ffprobe and ffmpeg on PATH. Packaging rejects missing tools, invalid MP3, decode errors and duration mismatch. Test-only injected probes are not used by the CLI.

For existing recordings, editorial acceptance is delegated; no founder per-recording approval. Acquisition artifacts remain drafts. Use original creator and license evidence, preserve required attribution, and prefer direct reuse of longer recordings. Technical decoding is not a listening score. Test signed-out, free and PLUS access on both website and installed PWA in isolated staging before production activation.

Before any private upload run `node wellbeing/audit-upload-plan.mjs NEW_OUTPUT`. Reject mismatched hashes, duplicate keys, missing objects, inconsistent session metadata or catalogue not last. This audit is offline and does not authorize deployment.

## Controlled release sequence
1. Verify editorial acceptance and rights; build and audit the private package.
2. Use a separate staging deployment, private R2 bucket and test-only membership database. Verify bindings are isolated from production before enabling the staging release flag. Never copy production member or payment records.
3. Verify signed-out and free users cannot retrieve catalogue, session or audio; verify a verified PLUS test identity can play, seek and resume audio in browser and installed PWA. Record evidence without credentials.
4. With production authorization, preserve existing private objects and upload the audited package, catalogue last, while the production release flag remains disabled.
5. Activate production only after staging evidence is accepted. Immediately verify anonymous denial, free denial and playback using an existing authorized PLUS identity on both surfaces. Do not create or modify production entitlements for testing.
6. On any failed or unavailable production verification, disable the release flag and restore previous objects if necessary. Do not declare release complete without production evidence.
