-- Production candidate only. Future checkout must create this binding with
-- the immutable server-owned pending order and its exact persisted FX quote.
CREATE TABLE IF NOT EXISTS plus_trial_live_order_bindings (
 trial_reference TEXT PRIMARY KEY REFERENCES plus_trial_reservations(reference),
 order_id TEXT NOT NULL UNIQUE REFERENCES plus_orders(id),
 CHECK(order_id=trial_reference)
);
CREATE TRIGGER IF NOT EXISTS plus_trial_live_order_binding_exact
BEFORE INSERT ON plus_trial_live_order_bindings
WHEN NOT EXISTS (
 SELECT 1 FROM plus_trial_reservations t JOIN plus_orders o ON o.id=NEW.order_id
 JOIN plus_customers c ON c.id=o.customer_id JOIN plus_order_quotes q ON q.order_id=o.id
 WHERE t.reference=NEW.trial_reference AND t.status='reserved' AND c.identity_subject=t.member_id
 AND o.brand='KIN' AND o.currency='ZAR' AND o.status='pending' AND o.payment_reference IS NULL
 AND o.amount_minor=t.recurring_minor AND q.settlement_zar_minor=t.recurring_minor
 AND q.plan_id=t.plan AND q.display_usd_minor=CASE t.plan WHEN 'monthly' THEN 899 ELSE 8999 END
 AND q.fx_source='server_verified' AND q.fx_rate_reference=t.quote_ref
 AND CAST(ROUND((julianday(q.accepted_at)-2440587.5)*86400000) AS INTEGER)=t.accepted_ms
)
BEGIN SELECT RAISE(ABORT,'invalid trial order binding'); END;
CREATE TRIGGER IF NOT EXISTS plus_trial_live_order_binding_immutable
BEFORE UPDATE ON plus_trial_live_order_bindings
BEGIN SELECT RAISE(ABORT,'immutable trial order binding'); END;
-- A conversion is valid only after all existing commercial ledger statements
-- have committed in the same atomic batch. Missing linkage aborts the batch.
CREATE TRIGGER IF NOT EXISTS plus_trial_live_conversion_commercial_guard
BEFORE INSERT ON plus_trial_verified_conversions
WHEN NOT EXISTS (
 SELECT 1 FROM plus_trial_live_verified_first_receipts f
 JOIN plus_trial_reservations t ON t.reference=f.trial_reference
 JOIN plus_trial_live_order_bindings b ON b.trial_reference=t.reference
 JOIN plus_orders o ON o.id=b.order_id JOIN plus_customers c ON c.id=o.customer_id
 JOIN plus_order_quotes q ON q.order_id=o.id
 JOIN plus_payment_reconciliations r ON r.order_id=o.id
 JOIN plus_payfast_recurring_links l ON l.initial_order_id=o.id
 JOIN plus_subscriptions s ON s.id=l.subscription_id AND s.customer_id=o.customer_id
 JOIN plus_payment_events e ON e.order_id=o.id AND e.provider_event_reference=f.provider_payment_ref
 JOIN members m ON m.id=t.member_id
 WHERE t.reference=NEW.trial_reference AND t.status='trialing' AND t.cancel_requested_ms IS NULL
 AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL AND c.identity_subject=t.member_id
 AND f.provider_payment_ref=NEW.provider_payment_reference AND f.paid_ms=NEW.first_paid_ms
 AND f.amount_minor=NEW.amount_minor AND f.mandate_digest=t.provider_mandate_ref
 AND o.brand='KIN' AND o.status='paid' AND o.currency='ZAR' AND o.amount_minor=f.amount_minor
 AND o.payment_reference=f.provider_payment_ref AND q.plan_id=t.plan AND q.settlement_zar_minor=f.amount_minor
 AND q.fx_rate_reference=t.quote_ref AND r.payment_reference=f.provider_payment_ref
 AND r.amount_minor=f.amount_minor AND r.currency='ZAR' AND r.verification_method='payfast_itn_and_server_validation'
 AND e.provider='PayFast' AND e.event_type='COMPLETE' AND s.brand='KIN' AND s.status='active'
 AND l.customer_id=o.customer_id AND l.plan_id=t.plan AND l.expected_zar_minor=f.amount_minor
 AND NOT EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence other WHERE other.trial_reference=t.reference AND (other.mandate_digest<>f.mandate_digest OR other.classification NOT IN ('zero_setup_observed','positive_receipt_observed') OR (other.amount_minor>0 AND other.provider_payment_ref<>f.provider_payment_ref)))
)
BEGIN SELECT RAISE(ABORT,'verified commercial conversion required'); END;
