-- Operator-reviewed production candidate. Apply only after all trial and
-- commercial ledger tables are verified. No automatic migration or flag change.
CREATE TABLE IF NOT EXISTS plus_trial_live_offers (
 quote_ref TEXT PRIMARY KEY NOT NULL,
 trial_reference TEXT NOT NULL UNIQUE,
 member_id TEXT NOT NULL REFERENCES members(id),
 plan TEXT NOT NULL CHECK(plan IN ('monthly','annual')),
 usd_minor INTEGER NOT NULL CHECK(usd_minor=CASE plan WHEN 'monthly' THEN 899 ELSE 8999 END),
 zar_minor INTEGER NOT NULL CHECK(typeof(zar_minor)='integer' AND zar_minor BETWEEN 500 AND 100000000),
 issued_ms INTEGER NOT NULL CHECK(typeof(issued_ms)='integer' AND issued_ms>=0),
 expires_ms INTEGER NOT NULL CHECK(typeof(expires_ms)='integer' AND expires_ms>issued_ms AND expires_ms-issued_ms<=600000),
 earliest_charge_ms INTEGER NOT NULL CHECK(typeof(earliest_charge_ms)='integer' AND earliest_charge_ms>=expires_ms+604800000),
 billing_date TEXT NOT NULL CHECK(date(billing_date,'+0 days') IS NOT NULL AND date(billing_date,'+0 days')=billing_date AND date(earliest_charge_ms/1000,'unixepoch','+2 hours')=billing_date),
 terms_version TEXT NOT NULL CHECK(terms_version='oppel-trial-v1-2026-12-06')
);
CREATE INDEX IF NOT EXISTS plus_trial_live_offers_member ON plus_trial_live_offers(member_id,issued_ms);
CREATE TRIGGER IF NOT EXISTS plus_trial_live_offers_immutable
BEFORE UPDATE ON plus_trial_live_offers
BEGIN SELECT RAISE(ABORT,'immutable trial offer'); END;
CREATE TABLE IF NOT EXISTS plus_trial_live_notices (
 quote_ref TEXT PRIMARY KEY NOT NULL REFERENCES plus_trial_live_offers(quote_ref),
 recipient_digest TEXT NOT NULL CHECK(length(recipient_digest)=64),
 accepted_ms INTEGER NOT NULL CHECK(typeof(accepted_ms)='integer' AND accepted_ms>=0),
 provider_id TEXT UNIQUE,
 delivered_ms INTEGER,
 verification_method TEXT CHECK(verification_method IN ('provider_delivery_lookup','authenticated_email_receipt')),
 CHECK((delivered_ms IS NULL AND verification_method IS NULL) OR (typeof(delivered_ms)='integer' AND delivered_ms>=accepted_ms AND provider_id IS NOT NULL AND verification_method IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS plus_trial_live_notices_time ON plus_trial_live_notices(accepted_ms);
CREATE TRIGGER IF NOT EXISTS plus_trial_live_notice_accept_exact
BEFORE INSERT ON plus_trial_live_notices
WHEN NEW.provider_id IS NOT NULL OR NEW.delivered_ms IS NOT NULL OR NOT EXISTS (
 SELECT 1 FROM plus_trial_live_offers o WHERE o.quote_ref=NEW.quote_ref AND NEW.accepted_ms>=o.issued_ms AND NEW.accepted_ms<o.expires_ms)
BEGIN SELECT RAISE(ABORT,'invalid trial notice consent'); END;
CREATE TRIGGER IF NOT EXISTS plus_trial_live_notice_immutable
BEFORE UPDATE ON plus_trial_live_notices
WHEN NEW.quote_ref IS NOT OLD.quote_ref OR NEW.recipient_digest IS NOT OLD.recipient_digest OR NEW.accepted_ms IS NOT OLD.accepted_ms
 OR (OLD.provider_id IS NOT NULL AND NEW.provider_id IS NOT OLD.provider_id)
 OR (OLD.delivered_ms IS NOT NULL AND (NEW.delivered_ms IS NOT OLD.delivered_ms OR NEW.verification_method IS NOT OLD.verification_method))
 OR (NEW.delivered_ms IS NOT NULL AND NOT EXISTS (SELECT 1 FROM plus_trial_live_offers o WHERE o.quote_ref=NEW.quote_ref AND NEW.delivered_ms<o.expires_ms AND o.earliest_charge_ms-NEW.delivered_ms>=604800000))
BEGIN SELECT RAISE(ABORT,'invalid trial notice transition'); END;
CREATE TABLE IF NOT EXISTS plus_trial_live_handoffs (
 trial_reference TEXT PRIMARY KEY NOT NULL REFERENCES plus_trial_reservations(reference),
 issued_ms INTEGER NOT NULL CHECK(typeof(issued_ms)='integer' AND issued_ms>=0)
);
CREATE TRIGGER IF NOT EXISTS plus_trial_live_handoff_exact
BEFORE INSERT ON plus_trial_live_handoffs
WHEN NOT EXISTS (
 SELECT 1 FROM plus_trial_reservations t JOIN plus_trial_live_offers o ON o.quote_ref=t.quote_ref
 JOIN plus_trial_live_notices n ON n.quote_ref=o.quote_ref
 JOIN plus_trial_live_order_bindings b ON b.trial_reference=t.reference
 JOIN members m ON m.id=t.member_id JOIN plus_customers c ON c.id=b.customer_id
 WHERE t.reference=NEW.trial_reference AND t.status='reserved' AND t.cancel_requested_ms IS NULL
 AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL AND c.identity_subject=t.member_id
 AND o.trial_reference=t.reference AND o.member_id=t.member_id AND o.plan=t.plan AND o.zar_minor=t.recurring_minor
 AND o.billing_date=t.billing_date AND o.earliest_charge_ms=t.earliest_charge_ms AND o.terms_version=t.terms_version
 AND n.accepted_ms=t.accepted_ms AND n.delivered_ms=t.notice_ms AND n.provider_id IS NOT NULL
 AND NEW.issued_ms>=n.delivered_ms AND NEW.issued_ms<o.expires_ms
 AND NOT EXISTS (SELECT 1 FROM plus_subscriptions s WHERE s.customer_id=c.id AND s.brand='KIN')
 AND NOT EXISTS (SELECT 1 FROM plus_orders p WHERE p.customer_id=c.id AND p.brand='KIN' AND p.status='pending')
)
BEGIN SELECT RAISE(ABORT,'verified live trial handoff required'); END;
CREATE TRIGGER IF NOT EXISTS plus_trial_live_handoff_immutable
BEFORE UPDATE ON plus_trial_live_handoffs
BEGIN SELECT RAISE(ABORT,'immutable trial handoff'); END;
-- Protect only members with an unresolved trial mandate. All other immediate
-- paid checkouts retain their existing code and behavior. No release of an
-- unobserved mandate based merely on elapsed time. The same trial reference
-- is reserved for its independently verified first paid conversion.
CREATE TRIGGER IF NOT EXISTS plus_trial_prevent_parallel_immediate_order
BEFORE INSERT ON plus_orders
WHEN NEW.brand='KIN' AND EXISTS (
 SELECT 1 FROM plus_trial_reservations t JOIN plus_customers c ON c.identity_subject=t.member_id
 WHERE c.id=NEW.customer_id AND t.reference<>NEW.id
 AND NOT EXISTS (SELECT 1 FROM plus_trial_verified_conversions v WHERE v.trial_reference=t.reference)
 AND (t.status<>'cancelled' OR NOT EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence e WHERE e.trial_reference=t.reference)
 OR EXISTS (SELECT 1 FROM plus_trial_live_provider_evidence e WHERE e.trial_reference=t.reference AND NOT EXISTS (SELECT 1 FROM plus_trial_live_cancel_confirmations k WHERE k.trial_reference=e.trial_reference AND k.mandate_digest=e.mandate_digest)))
)
BEGIN SELECT RAISE(ABORT,'resolve existing trial before another subscription'); END;
