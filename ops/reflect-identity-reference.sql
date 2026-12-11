-- Isolated synthetic identity store; never apply to production.
CREATE TABLE reflect_handoffs (
 digest TEXT PRIMARY KEY NOT NULL CHECK(length(digest)=64 AND digest NOT GLOB '*[^0-9a-f]*'),
 issuer TEXT NOT NULL, audience TEXT NOT NULL,
 challenge TEXT NOT NULL CHECK(length(challenge)=43),
 transaction_id TEXT NOT NULL CHECK(length(transaction_id)=64 AND transaction_id NOT GLOB '*[^0-9a-f]*'),
 subject TEXT NOT NULL, vault_id TEXT NOT NULL, main_session_id TEXT NOT NULL,
 expires_at INTEGER NOT NULL CHECK(expires_at BETWEEN 1 AND 9007199254740991)
) STRICT;
CREATE INDEX reflect_handoffs_expiry ON reflect_handoffs(expires_at);
CREATE TABLE reflect_vault_sessions (
 token_hash TEXT PRIMARY KEY NOT NULL CHECK(length(token_hash)=64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
 session_id TEXT UNIQUE NOT NULL CHECK(length(session_id)=64 AND session_id NOT GLOB '*[^0-9a-f]*'),
 issuer TEXT NOT NULL, audience TEXT NOT NULL,
 subject TEXT NOT NULL, vault_id TEXT NOT NULL, main_session_id TEXT NOT NULL,
 expires_at INTEGER NOT NULL CHECK(expires_at BETWEEN 1 AND 9007199254740991)
) STRICT;
CREATE INDEX reflect_vault_sessions_expiry ON reflect_vault_sessions(expires_at);
CREATE INDEX reflect_vault_sessions_source ON reflect_vault_sessions(main_session_id);
