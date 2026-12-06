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

CREATE TABLE IF NOT EXISTS kin_sandbox_trial_offers (
 quote_ref TEXT PRIMARY KEY,
 trial_reference TEXT NOT NULL UNIQUE,
 member_ref TEXT NOT NULL UNIQUE,
 owner_subject TEXT NOT NULL,
 plan TEXT NOT NULL CHECK(plan IN ('monthly','annual')),
 usd_minor INTEGER NOT NULL CHECK((plan='monthly' AND usd_minor=899) OR (plan='annual' AND usd_minor=8999)),
 zar_minor INTEGER NOT NULL CHECK(typeof(zar_minor)='integer' AND zar_minor BETWEEN 500 AND 100000000),
 issued_ms INTEGER NOT NULL,
 expires_ms INTEGER NOT NULL CHECK(expires_ms>issued_ms AND expires_ms-issued_ms<=600000)
);
CREATE TRIGGER IF NOT EXISTS kin_trial_offer_immutable
BEFORE UPDATE ON kin_sandbox_trial_offers
BEGIN SELECT RAISE(ABORT,'immutable sandbox offer'); END;

-- One actual test notice per quote, no recipient or message body stored.
CREATE TABLE IF NOT EXISTS kin_sandbox_trial_notices (
 quote_ref TEXT PRIMARY KEY REFERENCES kin_sandbox_trial_offers(quote_ref),
 owner_subject TEXT NOT NULL,
 recipient_digest TEXT NOT NULL CHECK(length(recipient_digest)=64),
 accepted_ms INTEGER NOT NULL CHECK(typeof(accepted_ms)='integer' AND accepted_ms>=0),
 provider_id TEXT UNIQUE,
 delivered_ms INTEGER CHECK(delivered_ms IS NULL OR (typeof(delivered_ms)='integer' AND delivered_ms>=accepted_ms AND provider_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS kin_trial_notice_owner_time ON kin_sandbox_trial_notices(owner_subject,accepted_ms);
CREATE TRIGGER IF NOT EXISTS kin_trial_notice_monotonic
BEFORE UPDATE ON kin_sandbox_trial_notices
WHEN NEW.quote_ref IS NOT OLD.quote_ref OR NEW.owner_subject IS NOT OLD.owner_subject OR NEW.recipient_digest IS NOT OLD.recipient_digest OR NEW.accepted_ms IS NOT OLD.accepted_ms OR (OLD.provider_id IS NOT NULL AND NEW.provider_id IS NOT OLD.provider_id) OR (OLD.delivered_ms IS NOT NULL AND NEW.delivered_ms IS NOT OLD.delivered_ms)
BEGIN SELECT RAISE(ABORT,'immutable trial notice evidence'); END;
