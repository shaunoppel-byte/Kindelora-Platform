-- STAGING ONLY: dedicated source-reference database, never the vault or member database.
-- Empty reviewed database only; never bind to public vault runtime.
CREATE TABLE reflect_source_ref(ref_hash TEXT PRIMARY KEY,subject TEXT NOT NULL,session_hash TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE INDEX reflect_source_ref_expiry ON reflect_source_ref(expires);
