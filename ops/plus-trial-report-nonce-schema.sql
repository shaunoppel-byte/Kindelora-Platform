-- Candidate transport replay journal only. Apply only after operator review.
-- Never stores report bytes, payment references, customer data or secrets.
CREATE TABLE IF NOT EXISTS plus_trial_report_transport_nonces (
 nonce TEXT PRIMARY KEY NOT NULL CHECK(typeof(nonce)='text' AND length(nonce)=32 AND nonce NOT GLOB '*[^0-9a-f]*'),
 issued_ms INTEGER NOT NULL CHECK(typeof(issued_ms)='integer' AND issued_ms>=0),
 consumed_ms INTEGER NOT NULL CHECK(typeof(consumed_ms)='integer' AND consumed_ms>=issued_ms AND consumed_ms-issued_ms<=300000)
);
CREATE TRIGGER IF NOT EXISTS plus_trial_report_transport_nonces_immutable
BEFORE UPDATE ON plus_trial_report_transport_nonces
BEGIN SELECT RAISE(ABORT,'immutable transport nonce'); END;
