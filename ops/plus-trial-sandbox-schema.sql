-- Isolated sandbox-only candidate, never apply to production D1.
CREATE TABLE IF NOT EXISTS kin_sandbox_trial_reservations (
 member_ref TEXT PRIMARY KEY CHECK(member_ref GLOB 'trial-qa-*' AND length(member_ref) BETWEEN 17 AND 89),
 reference TEXT NOT NULL UNIQUE,
 quote_ref TEXT NOT NULL UNIQUE,
 plan TEXT NOT NULL CHECK(plan IN ('monthly','annual')),
 recurring_minor INTEGER NOT NULL CHECK(typeof(recurring_minor)='integer' AND recurring_minor BETWEEN 500 AND 100000000),
 terms_version TEXT NOT NULL CHECK(terms_version='oppel-trial-v1-2026-12-06'),
 accepted_ms INTEGER NOT NULL CHECK(typeof(accepted_ms)='integer' AND accepted_ms>=0),
 notice_ms INTEGER NOT NULL CHECK(typeof(notice_ms)='integer' AND notice_ms>=accepted_ms),
 notice_ref TEXT NOT NULL UNIQUE,
 latest_activation_ms INTEGER NOT NULL CHECK(typeof(latest_activation_ms)='integer' AND latest_activation_ms>notice_ms),
 earliest_charge_ms INTEGER NOT NULL CHECK(typeof(earliest_charge_ms)='integer' AND earliest_charge_ms>=latest_activation_ms+604800000 AND earliest_charge_ms<latest_activation_ms+691200000),
 billing_date TEXT NOT NULL CHECK(length(billing_date)=10 AND date(earliest_charge_ms/1000,'unixepoch','+2 hours') IS NOT NULL AND date(earliest_charge_ms/1000,'unixepoch','+2 hours')=billing_date AND time(earliest_charge_ms/1000,'unixepoch','+2 hours')='00:00:00')
);
CREATE TRIGGER IF NOT EXISTS kin_sandbox_trial_evidence_immutable
BEFORE UPDATE ON kin_sandbox_trial_reservations
BEGIN SELECT RAISE(ABORT,'immutable sandbox consent evidence'); END;
