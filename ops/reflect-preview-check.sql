-- Read-only. Run only against an independently verified synthetic preview DB.
-- No member identifiers, session tokens, content or key material are returned.
WITH clock AS (SELECT CAST(strftime('%s','now') AS INTEGER)*1000 AS ms),
window_state AS (
 SELECT origin,issued_ms,expires_ms FROM reflect_preview_permit,clock
 WHERE singleton=1 AND issued_ms<=ms AND expires_ms>ms+1000
 AND expires_ms-issued_ms BETWEEN 1 AND 3600000
 AND origin GLOB 'https://????????.kindelora.pages.dev'
 AND substr(origin,9,8) NOT GLOB '*[^0-9a-f]*'
),
eligible AS (
 SELECT a.member_id FROM reflect_preview_accounts a
 JOIN window_state w USING(origin,issued_ms,expires_ms)
 JOIN members m ON m.id=a.member_id
 WHERE m.email_normalized=m.id||'@example.invalid'
 AND length(m.id) BETWEEN 8 AND 128 AND m.id NOT GLOB '*[^a-z0-9_-]*'
 AND m.id NOT GLOB 'wellbeing-prod-qa-*' AND m.id NOT GLOB 'trial-qa-*'
 AND m.id NOT GLOB 'reflect-synthetic-*'
 AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL
)
SELECT (SELECT count(*) FROM window_state) AS active_windows,
 (SELECT count(*) FROM reflect_preview_accounts) AS enrolled,
 (SELECT count(*) FROM eligible) AS eligible_accounts,
 (SELECT count(*) FROM members WHERE email_normalized IS NULL
  OR email_normalized<>id||'@example.invalid') AS unexpected_addresses,
 (SELECT count(*) FROM reflect_vaults WHERE member_id NOT IN (SELECT id FROM members)) AS orphan_vaults,
 (SELECT count(*) FROM reflect_entries WHERE member_id NOT IN (SELECT member_id FROM reflect_vaults)) AS orphan_entries;
