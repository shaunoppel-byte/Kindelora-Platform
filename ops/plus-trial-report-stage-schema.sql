-- Candidate-only report metadata. No report contents, customer data or receipt proof.
CREATE TABLE IF NOT EXISTS plus_trial_report_intake_candidates (
 report_sha256 TEXT PRIMARY KEY NOT NULL CHECK(typeof(report_sha256)='text' AND length(report_sha256)=64 AND report_sha256 NOT GLOB '*[^0-9a-f]*'),
 report_bytes INTEGER NOT NULL CHECK(typeof(report_bytes)='integer' AND report_bytes BETWEEN 1 AND 1048576),
 row_count INTEGER NOT NULL CHECK(typeof(row_count)='integer' AND row_count BETWEEN 0 AND 999),
 distinct_day_count INTEGER NOT NULL CHECK(typeof(distinct_day_count)='integer' AND distinct_day_count BETWEEN 0 AND row_count),
 received_ms INTEGER NOT NULL CHECK(typeof(received_ms)='integer' AND received_ms>=0)
);
CREATE TRIGGER IF NOT EXISTS plus_trial_report_intake_candidates_immutable
BEFORE UPDATE ON plus_trial_report_intake_candidates
BEGIN SELECT RAISE(ABORT,'immutable candidate report metadata'); END;
