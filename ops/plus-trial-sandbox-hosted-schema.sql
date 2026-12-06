-- Isolated sandbox only. Never apply to production D1.
CREATE TABLE IF NOT EXISTS kin_sandbox_trial_token_vault (
 trial_reference TEXT PRIMARY KEY REFERENCES kin_sandbox_trial_reservations(reference),
 merchant_id TEXT NOT NULL,
 mandate_digest TEXT NOT NULL UNIQUE CHECK(length(mandate_digest)=64),
 sealed_token TEXT NOT NULL CHECK(length(sealed_token)=129),
 observed_ms INTEGER NOT NULL CHECK(typeof(observed_ms)='integer' AND observed_ms>=0)
);
CREATE TABLE IF NOT EXISTS kin_sandbox_trial_hosted_handoffs (
 trial_reference TEXT PRIMARY KEY REFERENCES kin_sandbox_trial_reservations(reference),
 issued_ms INTEGER NOT NULL CHECK(typeof(issued_ms)='integer' AND issued_ms>=0)
);
CREATE TABLE IF NOT EXISTS kin_sandbox_trial_cancel_requests (
 trial_reference TEXT PRIMARY KEY REFERENCES kin_sandbox_trial_reservations(reference),
 requested_ms INTEGER NOT NULL CHECK(typeof(requested_ms)='integer' AND requested_ms>=0),
 confirmed_ms INTEGER CHECK(confirmed_ms IS NULL OR (typeof(confirmed_ms)='integer' AND confirmed_ms>=requested_ms))
);
CREATE TRIGGER IF NOT EXISTS kin_trial_vault_immutable
BEFORE UPDATE ON kin_sandbox_trial_token_vault
BEGIN SELECT RAISE(ABORT,'immutable encrypted sandbox mandate'); END;
CREATE TRIGGER IF NOT EXISTS kin_trial_cancel_monotonic
BEFORE UPDATE ON kin_sandbox_trial_cancel_requests
WHEN NEW.trial_reference IS NOT OLD.trial_reference OR NEW.requested_ms IS NOT OLD.requested_ms OR OLD.confirmed_ms IS NOT NULL OR NEW.confirmed_ms IS NULL
BEGIN SELECT RAISE(ABORT,'invalid cancellation transition'); END;
