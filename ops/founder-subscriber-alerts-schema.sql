-- Operator-reviewed additive migration; do not apply automatically.
-- Founder alerts only. No commercial table modifications, triggers or entitlement grants.
-- Payload is frozen for retry consistency. Do not store subscriber identity or payment credentials.
CREATE TABLE IF NOT EXISTS founder_subscriber_alert_outbox (
 event_key TEXT PRIMARY KEY NOT NULL CHECK(length(event_key)=64 AND event_key NOT GLOB '*[^0-9a-f]*'),
 event_type TEXT NOT NULL CHECK(event_type IN ('paid','trial')),
 occurred_ms INTEGER NOT NULL CHECK(typeof(occurred_ms)='integer' AND occurred_ms>=0),
 created_ms INTEGER NOT NULL CHECK(typeof(created_ms)='integer' AND created_ms>=occurred_ms),
 recipient TEXT NOT NULL CHECK(length(recipient) BETWEEN 3 AND 254),
 sender TEXT NOT NULL CHECK(length(sender) BETWEEN 3 AND 254),
 subject TEXT NOT NULL CHECK(length(subject) BETWEEN 1 AND 160),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 4000),
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sending','retry','accepted','review')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(typeof(attempts)='integer' AND attempts BETWEEN 0 AND 3),
 first_attempt_ms INTEGER,
 next_attempt_ms INTEGER NOT NULL,
 lease_until_ms INTEGER,
 claim_nonce TEXT,
 provider_message_id TEXT UNIQUE,
 accepted_ms INTEGER,
 CHECK((attempts=0 AND first_attempt_ms IS NULL) OR (attempts>0 AND first_attempt_ms IS NOT NULL)),
 CHECK((state='sending' AND lease_until_ms IS NOT NULL AND claim_nonce IS NOT NULL) OR (state<>'sending' AND lease_until_ms IS NULL AND claim_nonce IS NULL)),
 CHECK((state='accepted' AND accepted_ms IS NOT NULL AND provider_message_id IS NOT NULL) OR (state<>'accepted' AND accepted_ms IS NULL AND provider_message_id IS NULL))
);
CREATE INDEX IF NOT EXISTS founder_alert_queue ON founder_subscriber_alert_outbox(state,next_attempt_ms,created_ms);
CREATE INDEX IF NOT EXISTS founder_alert_budget ON founder_subscriber_alert_outbox(first_attempt_ms);
CREATE TRIGGER IF NOT EXISTS founder_alert_payload_immutable
BEFORE UPDATE ON founder_subscriber_alert_outbox
WHEN NEW.event_key IS NOT OLD.event_key OR NEW.event_type IS NOT OLD.event_type OR NEW.occurred_ms IS NOT OLD.occurred_ms OR NEW.created_ms IS NOT OLD.created_ms OR NEW.recipient IS NOT OLD.recipient OR NEW.sender IS NOT OLD.sender OR NEW.subject IS NOT OLD.subject OR NEW.body IS NOT OLD.body OR (OLD.first_attempt_ms IS NOT NULL AND NEW.first_attempt_ms IS NOT OLD.first_attempt_ms) OR NEW.attempts<OLD.attempts OR OLD.state='accepted'
BEGIN SELECT RAISE(ABORT,'immutable alert payload or accepted record'); END;
