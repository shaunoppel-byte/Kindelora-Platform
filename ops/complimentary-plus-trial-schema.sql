-- Operator-only additive migration. No payment, subscription, order or auth mutation.
-- Records contain only an existing member ID, consent version and lifecycle times.
-- Account erasure follows the existing member lifecycle (no retained email fingerprint).
CREATE TABLE IF NOT EXISTS plus_complimentary_trials (
 member_id TEXT PRIMARY KEY NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 accepted_ms INTEGER NOT NULL CHECK(typeof(accepted_ms)='integer' AND accepted_ms>=0),
 expires_ms INTEGER NOT NULL CHECK(typeof(expires_ms)='integer' AND expires_ms=accepted_ms+604800000),
 terms_version TEXT NOT NULL CHECK(terms_version='kin-card-free-trial-v1'),
 ended_ms INTEGER CHECK(ended_ms IS NULL OR (typeof(ended_ms)='integer' AND ended_ms>=accepted_ms AND ended_ms<expires_ms))
);
CREATE INDEX IF NOT EXISTS plus_complimentary_trials_started ON plus_complimentary_trials(accepted_ms);
CREATE TRIGGER IF NOT EXISTS plus_complimentary_trials_insert_active
BEFORE INSERT ON plus_complimentary_trials WHEN NEW.ended_ms IS NOT NULL
BEGIN SELECT RAISE(ABORT,'new pass must be active'); END;
CREATE TRIGGER IF NOT EXISTS plus_complimentary_trials_end_only
BEFORE UPDATE ON plus_complimentary_trials WHEN
 NEW.member_id IS NOT OLD.member_id OR NEW.accepted_ms IS NOT OLD.accepted_ms OR
 NEW.expires_ms IS NOT OLD.expires_ms OR NEW.terms_version IS NOT OLD.terms_version OR
 OLD.ended_ms IS NOT NULL OR NEW.ended_ms IS NULL
BEGIN SELECT RAISE(ABORT,'pass is immutable except first early end'); END;
