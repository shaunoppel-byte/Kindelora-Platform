-- Operator-only additive reporting evidence. Not an automatically applied migration.
-- Future authenticated, independently verified PayFast receipt handler must insert
-- the first positive payment atomically with its commercial ledger event.
CREATE TABLE IF NOT EXISTS plus_trial_verified_conversions (
 trial_reference TEXT PRIMARY KEY REFERENCES plus_trial_reservations(reference),
 provider_payment_reference TEXT NOT NULL UNIQUE,
 first_paid_ms INTEGER NOT NULL CHECK(typeof(first_paid_ms)='integer' AND first_paid_ms>=0),
 amount_minor INTEGER NOT NULL CHECK(typeof(amount_minor)='integer' AND amount_minor>=500),
 verified INTEGER NOT NULL CHECK(verified=1),
 verification_method TEXT NOT NULL CHECK(verification_method='payfast_itn_and_server_validation')
);
CREATE TRIGGER IF NOT EXISTS plus_trial_conversion_exact
BEFORE INSERT ON plus_trial_verified_conversions
WHEN NOT EXISTS (
 SELECT 1 FROM plus_trial_reservations t WHERE t.reference=NEW.trial_reference
 AND t.provider_mandate_ref IS NOT NULL AND t.trial_start_ms IS NOT NULL
 AND NEW.first_paid_ms>=t.earliest_charge_ms AND NEW.amount_minor=t.recurring_minor
)
BEGIN SELECT RAISE(ABORT,'invalid trial payment linkage'); END;
CREATE TRIGGER IF NOT EXISTS plus_trial_conversion_immutable
BEFORE UPDATE ON plus_trial_verified_conversions
BEGIN SELECT RAISE(ABORT,'immutable first conversion evidence'); END;
