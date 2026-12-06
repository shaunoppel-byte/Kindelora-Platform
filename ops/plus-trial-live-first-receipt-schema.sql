-- Operator-reviewed production candidate. Independent payment-time evidence,
-- not a paid membership, income or bank settlement.
CREATE TABLE IF NOT EXISTS plus_trial_live_verified_first_receipts (
 trial_reference TEXT PRIMARY KEY REFERENCES plus_trial_reservations(reference),
 provider_payment_ref TEXT NOT NULL UNIQUE REFERENCES plus_trial_live_provider_evidence(provider_payment_ref),
 mandate_digest TEXT NOT NULL CHECK(length(mandate_digest)=64),
 amount_minor INTEGER NOT NULL CHECK(typeof(amount_minor)='integer' AND amount_minor>=500),
 paid_ms INTEGER NOT NULL CHECK(typeof(paid_ms)='integer' AND paid_ms>=0),
 verified_ms INTEGER NOT NULL CHECK(typeof(verified_ms)='integer' AND verified_ms>=paid_ms),
 verification_method TEXT NOT NULL CHECK(verification_method='payfast_live_itn_query_and_history')
);
CREATE TRIGGER IF NOT EXISTS plus_trial_live_first_receipt_exact
BEFORE INSERT ON plus_trial_live_verified_first_receipts
WHEN NOT EXISTS (
 SELECT 1 FROM plus_trial_reservations t JOIN plus_trial_live_verified_activation a ON a.trial_reference=t.reference
 JOIN plus_trial_live_provider_evidence e ON e.trial_reference=t.reference
 JOIN members m ON m.id=t.member_id
 WHERE t.reference=NEW.trial_reference AND t.status='trialing' AND t.cancel_requested_ms IS NULL
 AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL
 AND e.provider_payment_ref=NEW.provider_payment_ref AND e.mandate_digest=a.mandate_digest
 AND NEW.mandate_digest=a.mandate_digest AND e.classification='positive_receipt_observed'
 AND e.amount_minor=NEW.amount_minor AND NEW.amount_minor=t.recurring_minor
 AND NEW.paid_ms>=a.next_charge_ms AND NEW.paid_ms>=t.earliest_charge_ms
 AND NEW.paid_ms<=e.observed_ms AND NEW.verified_ms>=e.observed_ms
 AND NOT EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence other WHERE other.trial_reference=t.reference AND (other.mandate_digest<>a.mandate_digest OR other.classification NOT IN ('zero_setup_observed','positive_receipt_observed') OR (other.amount_minor>0 AND other.provider_payment_ref<>e.provider_payment_ref)))
)
BEGIN SELECT RAISE(ABORT,'invalid verified first receipt'); END;
CREATE TRIGGER IF NOT EXISTS plus_trial_live_first_receipt_immutable
BEFORE UPDATE ON plus_trial_live_verified_first_receipts
BEGIN SELECT RAISE(ABORT,'immutable first receipt evidence'); END;
