# REFLECT design and release acceptance — #1409 / Group #63
Status: design candidate only. No sensitive data collection, production integration, deployment or compliance certification. Synthetic fixtures exclusively.

## Architecture and data boundaries
- Separate vault origin and minimal trusted code; no third-party scripts, marketing analytics or plaintext telemetry. Threat model malicious scripts, extensions, XSS, shared devices, stolen sessions, administrator misuse, tenant ID tampering, replay, key loss and compromised build chain. Treat app code integrity as a separate risk from encryption.
- Member authentication and vault unlock are distinct. Password reset must not automatically decrypt history. Member-controlled keys, reviewed authenticated encryption with unique nonces, versioned envelopes, integrity binding to tenant/entry/revision, reviewed key derivation and recovery. No custom cryptography. Separate encrypted data store; authenticated server ownership checks on every operation; no client-supplied ownership trust.
- Only encrypted content and minimal necessary metadata persist; encrypted local storage rather than plaintext localStorage. Define safe migration only through explicit opt-in; current local reflections are not a secure vault. No real data migration until accepted.
- No journal content, audio, transcript, report or mood data in finance, advertising, logs, support, AI training or notifications. No automatic cross-company sharing. Export and delete remain available after cancellation. Document backup deletion horizon and restore behavior. Avoid overclaiming E2EE or immediate deletion from backups.
- Adult-first scope pending legal review. PIIA/DPIA, lawful basis and special-category assessment, operators, transfers, retention, rights and breach response, Information Officer and security/legal acceptance required before real data. No claim of POPIA/GDPR certification.

## Voice and approval contract
Free-flow default, no interruption during speaking/writing or pauses. Curated prompts opt-in; context-aware AI deferred until separate approval. Microphone permission is not remote processing consent. Local transcription first; unsupported devices offer typing; no silent cloud fallback. Local exact-text read-back; original audio playback is not transcript review. Explicit read or listen review plus approval of exact immutable revision; any change invalidates prior review/approval. Save operation fails closed on empty, stale, unreviewed, unapproved or duplicate requests. Discard audio after transcription/cancel; only explicitly retained encrypted temporary text draft with documented expiry. No active-driving interaction. Provide accessible text controls and keyboard support. No automatic save.

## Weekly summary contract
Approved entries only, selected inclusion, editable separate derived draft, member-approved before archive or share. Summaries generated when vault unlocked, deterministic activity counts first, optional thematic analysis separately consented and labelled. No diagnosis, fabricated facts or emotional scoring. Local PDF and playback; protected export options; sharing is deliberate and privacy warning explains recipients may retain copies. Generic optional reminder (no journal data), account auth and vault unlock; respect provider quota and reserve registration capacity. No background plaintext decryption.

## Release gates
| Gate | Required evidence |
|---|---|
| A: design | threat model and data flow, legal/PIIA review, reviewed crypto/key/recovery protocol, operator/transfer assessment |
| B: synthetic prototype | exact revision approval, negative cross-tenant/auth/replay/XSS tests, no plaintext storage/logs/network, cancel/audio disposal, remote fallback blocked |
| C: integrated candidate | independent security assessment, recovery/restore/delete/export tested, web and installed app parity, accessibility, quota/load, retention, incident procedures |
| D: release | separate founder exact-head approval per GP-23; all applicable CI, branch enforcement, rollback and production privacy gates; no real collection until accepted |
| E: post-release | verify exact deployment and safe synthetic end-to-end checks; no invented CX or compliance score; report residual risks and rollback |

Commercial registration, PayFast, pricing, trial and entitlement remain protected. No real charge, new expenditure, or production feature flags. #1389 containment remains controlling. Do not mark this design as implementation. 
