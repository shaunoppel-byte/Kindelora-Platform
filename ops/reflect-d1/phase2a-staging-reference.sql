-- STAGING ONLY: dedicated source-reference database, never the vault or member database.
-- Empty reviewed database only; never bind to public vault runtime.
CREATE TABLE reflect_source_ref(ref_hash TEXT PRIMARY KEY NOT NULL CHECK(length(ref_hash)=64 AND ref_hash NOT GLOB '*[^0-9a-f]*'),subject TEXT NOT NULL,session_hash TEXT NOT NULL CHECK(length(session_hash)=64 AND session_hash NOT GLOB '*[^0-9a-f]*'),expires INTEGER NOT NULL CHECK(typeof(expires)='integer' AND expires BETWEEN 1 AND 9007199254740991));
CREATE INDEX reflect_source_ref_expiry ON reflect_source_ref(expires);
