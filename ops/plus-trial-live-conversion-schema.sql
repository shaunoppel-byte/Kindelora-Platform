-- Production candidate only. Future server-owned checkout records the exact
-- trusted FX quote and customer mapping here, without creating a pending paid
-- order that could interfere with existing immediate-subscription checkout.
CREATE TABLE IF NOT EXISTS plus_trial_live_order_bindings (
 trial_reference TEXT PRIMARY KEY NOT NULL REFERENCES plus_trial_reservations(reference),
 customer_id TEXT NOT NULL REFERENCES plus_customers(id),
 plan_id TEXT NOT NULL CHECK(plan_id IN ('monthly','annual')),
 display_usd_minor INTEGER NOT NULL CHECK(display_usd_minor=CASE plan_id WHEN 'monthly' THEN 899 ELSE 8999 END),
 settlement_zar_minor INTEGER NOT NULL CHECK(typeof(settlement_zar_minor)='integer' AND settlement_zar_minor>=500),
 fx_source TEXT NOT NULL CHECK(fx_source='server_verified'),
 fx_rate_reference TEXT NOT NULL UNIQUE,
 quoted_at TEXT NOT NULL,
 expires_at TEXT NOT NULL,
 accepted_at TEXT NOT NULL,
 CHECK(julianday(quoted_at) IS NOT NULL AND julianday(expires_at) IS NOT NULL AND julianday(accepted_at) IS NOT NULL AND julianday(quoted_at)<=julianday(accepted_at) AND julianday(accepted_at)<julianday(expires_at))
);
CREATE TRIGGER IF NOT EXISTS plus_trial_live_order_binding_exact
BEFORE INSERT ON plus_trial_live_order_bindings
WHEN NOT EXISTS (
 SELECT 1 FROM plus_trial_reservations t JOIN plus_customers c ON c.id=NEW.customer_id
 WHERE t.reference=NEW.trial_reference AND t.status='reserved' AND c.identity_subject=t.member_id
 AND NEW.settlement_zar_minor=t.recurring_minor AND NEW.plan_id=t.plan AND NEW.fx_rate_reference=t.quote_ref
 AND CAST(ROUND((julianday(NEW.accepted_at)-2440587.5)*86400000) AS INTEGER)=t.accepted_ms
 AND NOT EXISTS (SELECT 1 FROM plus_orders o WHERE o.id=t.reference)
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
 JOIN plus_orders o ON o.id=b.trial_reference AND o.customer_id=b.customer_id JOIN plus_customers c ON c.id=o.customer_id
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
 AND q.fx_rate_reference=t.quote_ref AND q.fx_rate_reference=b.fx_rate_reference AND q.quoted_at=b.quoted_at AND q.expires_at=b.expires_at AND q.accepted_at=b.accepted_at AND q.display_usd_minor=b.display_usd_minor AND q.fx_source=b.fx_source AND r.payment_reference=f.provider_payment_ref
 AND r.amount_minor=f.amount_minor AND r.currency='ZAR' AND r.verification_method='payfast_itn_and_server_validation'
 AND e.provider='PayFast' AND e.event_type='COMPLETE' AND s.brand='KIN' AND s.status='active'
 AND l.customer_id=o.customer_id AND l.plan_id=t.plan AND l.expected_zar_minor=f.amount_minor
 AND NOT EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence other WHERE other.trial_reference=t.reference AND (other.mandate_digest<>f.mandate_digest OR other.classification NOT IN ('zero_setup_observed','positive_receipt_observed') OR (other.amount_minor>0 AND other.provider_payment_ref<>f.provider_payment_ref)))
)
BEGIN SELECT RAISE(ABORT,'verified commercial conversion required'); END;
