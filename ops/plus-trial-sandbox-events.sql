-- Sandbox fixture events only. Apply after plus-trial-sandbox-schema.sql,
-- never to production D1. No provider tokens or real customer data.
CREATE TABLE IF NOT EXISTS kin_sandbox_trial_events (
 event_ref TEXT PRIMARY KEY,
 trial_reference TEXT NOT NULL REFERENCES kin_sandbox_trial_reservations(reference),
 sequence INTEGER NOT NULL CHECK(typeof(sequence)='integer' AND sequence BETWEEN 1 AND 100),
 event_type TEXT NOT NULL CHECK(event_type IN ('mandate','cancel_request','cancel_confirm','first_payment','expire')),
 observed_ms INTEGER NOT NULL CHECK(typeof(observed_ms)='integer' AND observed_ms>=0),
 payload_json TEXT NOT NULL CHECK(length(payload_json) BETWEEN 2 AND 2048 AND json_valid(payload_json)),
 mandate_ref TEXT,
 payment_ref TEXT,
 UNIQUE(trial_reference,sequence),
 CHECK((event_type='mandate' AND mandate_ref IS NOT NULL) OR (event_type!='mandate' AND mandate_ref IS NULL)),
 CHECK((event_type='first_payment' AND payment_ref IS NOT NULL) OR (event_type!='first_payment' AND payment_ref IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS kin_sandbox_trial_unique_mandate ON kin_sandbox_trial_events(mandate_ref) WHERE mandate_ref IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS kin_sandbox_trial_unique_payment ON kin_sandbox_trial_events(payment_ref) WHERE payment_ref IS NOT NULL;
CREATE TRIGGER IF NOT EXISTS kin_sandbox_trial_event_sequence
BEFORE INSERT ON kin_sandbox_trial_events
WHEN NEW.sequence != 1+COALESCE((SELECT MAX(sequence) FROM kin_sandbox_trial_events WHERE trial_reference=NEW.trial_reference),0)
BEGIN SELECT RAISE(ABORT,'stale trial event sequence'); END;
CREATE TRIGGER IF NOT EXISTS kin_sandbox_trial_events_no_update
BEFORE UPDATE ON kin_sandbox_trial_events
BEGIN SELECT RAISE(ABORT,'immutable trial event'); END;
CREATE TRIGGER IF NOT EXISTS kin_sandbox_trial_events_no_delete
BEFORE DELETE ON kin_sandbox_trial_events
BEGIN SELECT RAISE(ABORT,'immutable trial event'); END;
