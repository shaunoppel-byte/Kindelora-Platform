-- REFLECT Phase 2A: ciphertext-only member vault.
-- The vault key envelope and entry ciphertext are opaque to the server.
CREATE TABLE IF NOT EXISTS reflect_vaults (
 member_id TEXT PRIMARY KEY NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 wrapped_key TEXT NOT NULL,
 salt TEXT NOT NULL,
 iv TEXT NOT NULL,
 kdf_iterations INTEGER NOT NULL CHECK(kdf_iterations=250000),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS reflect_entries (
 member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 entry_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 iv TEXT NOT NULL,
 ciphertext TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(member_id,entry_id)
);

CREATE INDEX IF NOT EXISTS reflect_entries_updated ON reflect_entries(member_id,updated_at DESC);
