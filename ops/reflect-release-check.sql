-- Read-only staging diagnostics. Return only counts. No member, credential,
-- payment, permit or journal values. Missing core tables fail the query.
WITH required(name) AS (VALUES
 ('plus_complimentary_trials'),('plus_complimentary_trials_started'),
 ('plus_complimentary_trials_insert_active'),('plus_complimentary_trials_end_only'),
 ('plus_complimentary_grants'),('plus_trial_reservations'),('plus_orders'),
 ('plus_customers'),('plus_subscriptions')),
guards(name) AS (VALUES ('plus_trial_insert_reserved'),('plus_trial_immutable_terms'),
 ('plus_trial_state_transition'),('plus_trial_no_delete')),
eligible AS (
 SELECT a.member_id FROM reflect_preview_accounts a
 JOIN reflect_preview_permit p USING(origin,issued_ms,expires_ms)
 JOIN members m ON m.id=a.member_id
 WHERE p.singleton=1 AND p.issued_ms<=unixepoch()*1000 AND p.expires_ms>unixepoch()*1000+1000
 AND p.expires_ms-p.issued_ms BETWEEN 1 AND 3600000
 AND m.disabled_at IS NULL AND m.email_verified_at IS NOT NULL
 AND m.email_normalized=m.id||'@example.invalid'
)
SELECT
 (SELECT count(*) FROM required WHERE NOT EXISTS
  (SELECT 1 FROM sqlite_schema s WHERE s.name=required.name)) AS missing_trial_objects,
 (SELECT count(*) FROM guards WHERE NOT EXISTS
  (SELECT 1 FROM sqlite_schema s WHERE s.name=guards.name AND s.type='trigger'
   AND s.tbl_name='plus_trial_reservations')) AS missing_reservation_guards,
 (SELECT count(*) FROM members) AS members_total,
 (SELECT count(*) FROM member_sessions) AS sessions_total,
 (SELECT count(*) FROM member_sessions s WHERE NOT EXISTS
  (SELECT 1 FROM eligible e WHERE e.member_id=s.member_id)) AS sessions_outside_roster,
 (SELECT count(*) FROM member_login_limits) AS login_limits,
 (SELECT count(*) FROM reflect_preview_permit) AS permits_total,
 (SELECT count(*) FROM reflect_preview_accounts) AS enrollments_total,
 (SELECT count(*) FROM reflect_vaults) AS vaults_total,
 (SELECT count(*) FROM reflect_entries) AS entries_total,
 (SELECT count(*) FROM plus_complimentary_trials) AS trials_total,
 (SELECT count(*) FROM plus_orders) AS orders_total,
 (SELECT count(*) FROM plus_subscriptions) AS subscriptions_total;
