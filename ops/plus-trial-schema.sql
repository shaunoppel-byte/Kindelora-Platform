-- Operator-only additive schema. Never execute automatically.
-- Separate from paid orders, plus_subscriptions and complimentary memberships.
CREATE TABLE IF NOT EXISTS plus_trial_reservations (
 member_id TEXT NOT NULL REFERENCES members(id),
 brand TEXT NOT NULL DEFAULT 'KIN' CHECK(brand='KIN'),
 reference TEXT NOT NULL UNIQUE,
 quote_ref TEXT NOT NULL UNIQUE,
 plan TEXT NOT NULL CHECK(plan IN ('monthly','annual')),
 currency TEXT NOT NULL CHECK(currency='ZAR'),
 recurring_minor INTEGER NOT NULL CHECK(typeof(recurring_minor)='integer' AND recurring_minor>=500 AND recurring_minor<=100000000),
 terms_version TEXT NOT NULL CHECK(terms_version='oppel-trial-v1-2026-12-06'),
 accepted_ms INTEGER NOT NULL CHECK(typeof(accepted_ms)='integer' AND accepted_ms>=0),
 notice_ms INTEGER NOT NULL CHECK(typeof(notice_ms)='integer' AND notice_ms>=accepted_ms),
 billing_date TEXT NOT NULL CHECK(length(billing_date)=10 AND billing_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND date(billing_date,'+0 days') IS NOT NULL AND date(billing_date,'+0 days')=billing_date),
 earliest_charge_ms INTEGER NOT NULL CHECK(typeof(earliest_charge_ms)='integer' AND earliest_charge_ms>=notice_ms+604800000),
 status TEXT NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','trialing','cancel_pending','cancelled','expired')),
 provider_mandate_ref TEXT UNIQUE,
 trial_start_ms INTEGER,
 trial_end_ms INTEGER,
 cancel_requested_ms INTEGER,
 provider_cancelled_ms INTEGER,
 CHECK((trial_start_ms IS NULL AND trial_end_ms IS NULL AND provider_mandate_ref IS NULL) OR
       (provider_mandate_ref IS NOT NULL AND trial_start_ms IS NOT NULL AND trial_end_ms IS NOT NULL AND typeof(trial_start_ms)='integer' AND typeof(trial_end_ms)='integer' AND trial_start_ms>=notice_ms AND trial_end_ms=trial_start_ms+604800000 AND earliest_charge_ms>=trial_end_ms AND length(provider_mandate_ref) BETWEEN 1 AND 128)),
 CHECK(status!='trialing' OR (provider_mandate_ref IS NOT NULL AND trial_start_ms IS NOT NULL AND trial_end_ms IS NOT NULL)),
 CHECK(status!='reserved' OR provider_mandate_ref IS NULL),
 CHECK(date(earliest_charge_ms/1000,'unixepoch','+2 hours') IS NOT NULL AND date(earliest_charge_ms/1000,'unixepoch','+2 hours')=billing_date),
 CHECK(status NOT IN ('cancel_pending','cancelled') OR (typeof(cancel_requested_ms)='integer' AND cancel_requested_ms>=accepted_ms)),
 CHECK(status!='cancelled' OR (typeof(provider_cancelled_ms)='integer' AND provider_cancelled_ms>=cancel_requested_ms)),
 CHECK(status='cancelled' OR provider_cancelled_ms IS NULL),
 PRIMARY KEY(member_id,brand)
);
CREATE TRIGGER IF NOT EXISTS plus_trial_insert_reserved
BEFORE INSERT ON plus_trial_reservations
WHEN NEW.status!='reserved' OR NEW.provider_mandate_ref IS NOT NULL OR NEW.trial_start_ms IS NOT NULL OR NEW.trial_end_ms IS NOT NULL OR NEW.cancel_requested_ms IS NOT NULL OR NEW.provider_cancelled_ms IS NOT NULL
BEGIN SELECT RAISE(ABORT,'trial must start reserved'); END;
CREATE TRIGGER IF NOT EXISTS plus_trial_immutable_terms
BEFORE UPDATE ON plus_trial_reservations
WHEN NEW.member_id IS NOT OLD.member_id OR NEW.brand IS NOT OLD.brand OR NEW.reference IS NOT OLD.reference OR NEW.quote_ref IS NOT OLD.quote_ref OR NEW.plan IS NOT OLD.plan OR NEW.currency IS NOT OLD.currency OR NEW.recurring_minor IS NOT OLD.recurring_minor OR NEW.terms_version IS NOT OLD.terms_version OR NEW.accepted_ms IS NOT OLD.accepted_ms OR NEW.notice_ms IS NOT OLD.notice_ms OR NEW.billing_date IS NOT OLD.billing_date OR NEW.earliest_charge_ms IS NOT OLD.earliest_charge_ms
 OR (OLD.provider_mandate_ref IS NOT NULL AND NEW.provider_mandate_ref IS NOT OLD.provider_mandate_ref)
 OR (OLD.trial_start_ms IS NOT NULL AND NEW.trial_start_ms IS NOT OLD.trial_start_ms)
 OR (OLD.trial_end_ms IS NOT NULL AND NEW.trial_end_ms IS NOT OLD.trial_end_ms)
 OR (OLD.cancel_requested_ms IS NOT NULL AND NEW.cancel_requested_ms IS NOT OLD.cancel_requested_ms)
 OR (OLD.provider_cancelled_ms IS NOT NULL AND NEW.provider_cancelled_ms IS NOT OLD.provider_cancelled_ms)
BEGIN SELECT RAISE(ABORT,'immutable trial evidence'); END;
CREATE TRIGGER IF NOT EXISTS plus_trial_state_transition
BEFORE UPDATE ON plus_trial_reservations
WHEN NOT (
 (OLD.status='reserved' AND NEW.status IN ('trialing','cancel_pending','expired')) OR
 (OLD.status='trialing' AND NEW.status IN ('cancel_pending','expired')) OR
 (OLD.status='expired' AND NEW.status='cancel_pending') OR
 (OLD.status='cancel_pending' AND NEW.status='cancelled')
)
BEGIN SELECT RAISE(ABORT,'invalid trial transition'); END;
-- Historical trial-use evidence persists. Production retention/erasure must be
-- designed and approved separately; this candidate is not an applied migration.
CREATE TRIGGER IF NOT EXISTS plus_trial_no_delete
BEFORE DELETE ON plus_trial_reservations
BEGIN SELECT RAISE(ABORT,'trial history cannot be deleted by checkout'); END;
