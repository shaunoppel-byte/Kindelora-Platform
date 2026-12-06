-- Operator-reviewed production-only migration. Not applied automatically.
-- Evidence is not a paid order, a subscription or a trial grant.
-- Retain every authenticated distinct provider transaction for reconciliation,
-- including late or conflicting mandates. Raw card data and tokens never stored.
CREATE TABLE IF NOT EXISTS plus_trial_live_provider_evidence (
 provider_payment_ref TEXT PRIMARY KEY,
 trial_reference TEXT NOT NULL REFERENCES plus_trial_reservations(reference),
 merchant_id TEXT NOT NULL CHECK(length(merchant_id) BETWEEN 8 AND 16),
 amount_minor INTEGER NOT NULL CHECK(typeof(amount_minor)='integer' AND amount_minor BETWEEN 0 AND 100000000),
 mandate_digest TEXT NOT NULL CHECK(length(mandate_digest)=64),
 sealed_mandate TEXT NOT NULL CHECK(length(sealed_mandate)=129),
 billing_date TEXT CHECK(billing_date IS NULL OR (length(billing_date)=10 AND date(billing_date,'+0 days') IS NOT NULL AND date(billing_date,'+0 days')=billing_date)),
 classification TEXT NOT NULL CHECK(classification IN ('zero_setup_observed','late_or_ineligible_setup','billing_date_mismatch','amount_mismatch','early_receipt_observed','positive_receipt_observed')),
 fingerprint TEXT NOT NULL CHECK(length(fingerprint)=64),
 observed_ms INTEGER NOT NULL CHECK(typeof(observed_ms)='integer' AND observed_ms>=0),
 verification_method TEXT NOT NULL CHECK(verification_method='payfast_live_itn_and_server_validation')
);
CREATE INDEX IF NOT EXISTS plus_trial_live_evidence_reference ON plus_trial_live_provider_evidence(trial_reference,observed_ms);
CREATE INDEX IF NOT EXISTS plus_trial_live_evidence_mandate ON plus_trial_live_provider_evidence(mandate_digest);
CREATE TRIGGER IF NOT EXISTS plus_trial_live_evidence_immutable
BEFORE UPDATE ON plus_trial_live_provider_evidence
BEGIN SELECT RAISE(ABORT,'immutable live trial provider evidence'); END;
-- This independently verified activation evidence is deliberately distinct
-- from zero-fee callback intake. Only a future verified schedule/reconciliation
-- writer may insert it. No sandbox evidence or test grants are imported.
CREATE TABLE IF NOT EXISTS plus_trial_live_verified_activation (
 trial_reference TEXT PRIMARY KEY REFERENCES plus_trial_reservations(reference),
 provider_payment_ref TEXT NOT NULL UNIQUE REFERENCES plus_trial_live_provider_evidence(provider_payment_ref),
 mandate_digest TEXT NOT NULL UNIQUE CHECK(length(mandate_digest)=64),
 setup_verified_ms INTEGER NOT NULL CHECK(typeof(setup_verified_ms)='integer' AND setup_verified_ms>=0),
 next_charge_ms INTEGER NOT NULL CHECK(typeof(next_charge_ms)='integer' AND next_charge_ms>=setup_verified_ms+604800000),
 schedule_verified_ms INTEGER NOT NULL CHECK(typeof(schedule_verified_ms)='integer' AND schedule_verified_ms>=setup_verified_ms),
 verification_method TEXT NOT NULL CHECK(verification_method='payfast_live_itn_and_independent_schedule')
);
CREATE TRIGGER IF NOT EXISTS plus_trial_live_activation_exact
BEFORE INSERT ON plus_trial_live_verified_activation
WHEN NOT EXISTS (
 SELECT 1 FROM plus_trial_reservations t JOIN members m ON m.id=t.member_id JOIN plus_trial_live_provider_evidence e ON e.trial_reference=t.reference
 WHERE m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL AND t.reference=NEW.trial_reference AND t.status='reserved' AND t.cancel_requested_ms IS NULL
 AND e.provider_payment_ref=NEW.provider_payment_ref AND e.mandate_digest=NEW.mandate_digest
 AND e.amount_minor=0 AND e.classification='zero_setup_observed'
 AND NEW.setup_verified_ms>=e.observed_ms AND NEW.setup_verified_ms>=t.notice_ms
 AND NEW.setup_verified_ms+604800000<=t.earliest_charge_ms
 AND NEW.next_charge_ms>=t.earliest_charge_ms
 AND date(NEW.next_charge_ms/1000,'unixepoch','+2 hours')=t.billing_date
 AND NEW.schedule_verified_ms<t.earliest_charge_ms
 AND NOT EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence other WHERE other.trial_reference=t.reference AND (other.mandate_digest<>NEW.mandate_digest OR other.classification<>'zero_setup_observed'))
)
BEGIN SELECT RAISE(ABORT,'invalid live trial activation evidence'); END;
CREATE TRIGGER IF NOT EXISTS plus_trial_live_activation_immutable
BEFORE UPDATE ON plus_trial_live_verified_activation
BEGIN SELECT RAISE(ABORT,'immutable live trial activation evidence'); END;
CREATE TRIGGER IF NOT EXISTS plus_trial_live_trialing_requires_activation
BEFORE UPDATE ON plus_trial_reservations
WHEN NEW.status='trialing' AND NOT EXISTS (
 SELECT 1 FROM plus_trial_live_verified_activation a WHERE a.trial_reference=NEW.reference
 AND a.mandate_digest=NEW.provider_mandate_ref AND a.setup_verified_ms=NEW.trial_start_ms
 AND NEW.trial_end_ms=NEW.trial_start_ms+604800000
)
BEGIN SELECT RAISE(ABORT,'verified live activation required'); END;

-- One SQL statement commits both schedule evidence and trial activation, or
-- aborts both. No partial activation if cancellation or another writer wins.
CREATE TRIGGER IF NOT EXISTS plus_trial_live_activation_commit
AFTER INSERT ON plus_trial_live_verified_activation
BEGIN
 UPDATE plus_trial_reservations
 SET status='trialing',provider_mandate_ref=NEW.mandate_digest,
 trial_start_ms=NEW.setup_verified_ms,trial_end_ms=NEW.setup_verified_ms+604800000
 WHERE reference=NEW.trial_reference AND status='reserved' AND cancel_requested_ms IS NULL;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'live trial activation not committed') END;
END;
