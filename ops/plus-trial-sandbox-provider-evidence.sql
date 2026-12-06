-- Isolated sandbox only. Distinct from synthetic event journal and live ledgers.
CREATE TABLE IF NOT EXISTS kin_sandbox_trial_provider_evidence (
 provider_payment_ref TEXT PRIMARY KEY NOT NULL,
 trial_reference TEXT NOT NULL REFERENCES kin_sandbox_trial_reservations(reference),
 merchant_id TEXT NOT NULL,
 amount_minor INTEGER NOT NULL CHECK(typeof(amount_minor)='integer' AND amount_minor BETWEEN 0 AND 100000000),
 mandate_digest TEXT NOT NULL CHECK(length(mandate_digest)=64),
 billing_date TEXT,
 classification TEXT NOT NULL CHECK(classification IN ('zero_setup_observed','positive_receipt_observed','early_receipt_observed','amount_mismatch','billing_date_mismatch')),
 fingerprint TEXT NOT NULL CHECK(length(fingerprint)=64),
 observed_ms INTEGER NOT NULL CHECK(typeof(observed_ms)='integer' AND observed_ms>=0)
);
CREATE TRIGGER IF NOT EXISTS kin_trial_provider_evidence_immutable
BEFORE UPDATE ON kin_sandbox_trial_provider_evidence
BEGIN SELECT RAISE(ABORT,'immutable provider evidence'); END;
CREATE TRIGGER IF NOT EXISTS kin_trial_provider_evidence_no_delete
BEFORE DELETE ON kin_sandbox_trial_provider_evidence
BEGIN SELECT RAISE(ABORT,'immutable provider evidence'); END;
