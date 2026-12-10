-- Synthetic reference schema only; do not deploy to D1 or production.
CREATE TABLE reflect_envelopes (
 vault_id TEXT NOT NULL CHECK(length(vault_id) BETWEEN 1 AND 128),
 entry_id TEXT NOT NULL CHECK(length(entry_id) BETWEEN 1 AND 128),
 revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
 deleted INTEGER NOT NULL CHECK(deleted IN (0,1)),
 key_version INTEGER,
 iv TEXT,
 ciphertext TEXT,
 PRIMARY KEY(vault_id,entry_id),
 CHECK((deleted=1 AND key_version IS NULL AND iv IS NULL AND ciphertext IS NULL) OR
 (deleted=0 AND key_version IS NOT NULL AND key_version BETWEEN 1 AND 9007199254740991 AND iv IS NOT NULL AND length(iv)=24 AND iv NOT GLOB '*[^0-9a-f]*' AND ciphertext IS NOT NULL AND length(ciphertext) BETWEEN 34 AND 120032 AND length(ciphertext)%2=0 AND ciphertext NOT GLOB '*[^0-9a-f]*'))
) STRICT;
CREATE TABLE reflect_recovery_records (
 vault_id TEXT NOT NULL CHECK(length(vault_id) BETWEEN 1 AND 128),
 key_version INTEGER NOT NULL CHECK(key_version BETWEEN 1 AND 9007199254740991),
 iv TEXT NOT NULL CHECK(length(iv)=24 AND iv NOT GLOB '*[^0-9a-f]*'),
 wrapped TEXT NOT NULL CHECK(length(wrapped)=96 AND wrapped NOT GLOB '*[^0-9a-f]*'),
 PRIMARY KEY(vault_id,key_version)
) STRICT;
