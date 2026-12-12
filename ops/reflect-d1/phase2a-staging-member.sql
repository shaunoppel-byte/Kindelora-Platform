-- SYNTHETIC STAGING ONLY: kindelora-reflect-member-staging.
-- Minimal read-side contract for existing member authentication and PLUS checks.
-- No registration, payment, trial activation, real accounts, secrets or production migrations.
CREATE TABLE members (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id) BETWEEN 1 AND 128),
 email_normalized TEXT NOT NULL UNIQUE CHECK(email_normalized LIKE '%@example.invalid'),
 email_verified_at TEXT,
 disabled_at TEXT
);
CREATE TABLE member_sessions (
 token_hash TEXT PRIMARY KEY NOT NULL CHECK(length(token_hash)=64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
 member_id TEXT NOT NULL REFERENCES members(id),
 expires_at TEXT NOT NULL
);
CREATE TABLE plus_customers (
 id TEXT PRIMARY KEY NOT NULL,
 identity_subject TEXT NOT NULL UNIQUE REFERENCES members(id)
);
CREATE TABLE plus_subscriptions (
 customer_id TEXT NOT NULL REFERENCES plus_customers(id),
 brand TEXT NOT NULL CHECK(brand='KIN'),
 status TEXT NOT NULL CHECK(status IN ('active','cancelled','expired')),
 current_period_end TEXT NOT NULL,
 PRIMARY KEY(customer_id,brand)
);
CREATE TABLE plus_complimentary_grants (
 member_id TEXT NOT NULL REFERENCES members(id),
 brand TEXT NOT NULL CHECK(brand='KIN'),
 revoked_at TEXT,
 PRIMARY KEY(member_id,brand)
);
