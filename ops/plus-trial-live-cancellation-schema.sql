-- Production candidate; never applied automatically.
-- Per-mandate confirmations remain separate from the cancellation request.
CREATE TABLE IF NOT EXISTS plus_trial_live_cancel_confirmations (
 trial_reference TEXT NOT NULL REFERENCES plus_trial_reservations(reference),
 mandate_digest TEXT NOT NULL CHECK(length(mandate_digest)=64),
 provider_payment_ref TEXT NOT NULL REFERENCES plus_trial_live_provider_evidence(provider_payment_ref),
 confirmed_ms INTEGER NOT NULL CHECK(typeof(confirmed_ms)='integer' AND confirmed_ms>=0),
 verification_method TEXT NOT NULL CHECK(verification_method='payfast_live_independent_cancel_fetch'),
 PRIMARY KEY(trial_reference,mandate_digest)
);
CREATE TRIGGER IF NOT EXISTS plus_trial_live_cancel_confirmation_exact
BEFORE INSERT ON plus_trial_live_cancel_confirmations
WHEN NOT EXISTS (
 SELECT 1 FROM plus_trial_reservations t JOIN plus_trial_live_provider_evidence e ON e.trial_reference=t.reference
 WHERE t.reference=NEW.trial_reference AND t.status IN ('cancel_pending','cancelled')
 AND t.cancel_requested_ms IS NOT NULL AND NEW.confirmed_ms>=t.cancel_requested_ms
 AND e.provider_payment_ref=NEW.provider_payment_ref AND e.mandate_digest=NEW.mandate_digest
 AND NEW.confirmed_ms>=e.observed_ms
)
BEGIN SELECT RAISE(ABORT,'invalid cancellation evidence'); END;
CREATE TRIGGER IF NOT EXISTS plus_trial_live_cancel_confirmation_immutable
BEFORE UPDATE ON plus_trial_live_cancel_confirmations
BEGIN SELECT RAISE(ABORT,'immutable cancellation evidence'); END;
CREATE TRIGGER IF NOT EXISTS plus_trial_live_cancelled_requires_confirmation
BEFORE UPDATE ON plus_trial_reservations
WHEN NEW.status='cancelled' AND (
 NOT EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence e WHERE e.trial_reference=NEW.reference)
 OR EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence e WHERE e.trial_reference=NEW.reference
 AND NOT EXISTS (SELECT 1 FROM plus_trial_live_cancel_confirmations c WHERE c.trial_reference=e.trial_reference AND c.mandate_digest=e.mandate_digest))
)
BEGIN SELECT RAISE(ABORT,'unconfirmed trial mandates'); END;
