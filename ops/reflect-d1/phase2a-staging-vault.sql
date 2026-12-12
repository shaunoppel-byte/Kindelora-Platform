-- STAGING ONLY: kindelora-reflect-staging. Never run on an existing member/finance/payment database.
-- Empty reviewed dedicated database only; confirm actual binding ID before applying.
-- Candidate for a dedicated REFLECT database ONLY. Do not apply to member/finance DB.
CREATE TABLE reflect_vault (
  owner TEXT PRIMARY KEY NOT NULL CHECK(length(owner) BETWEEN 1 AND 128),
  vault TEXT NOT NULL CHECK(length(vault) BETWEEN 1 AND 128),
  epoch INTEGER NOT NULL CHECK(typeof(epoch)='integer' AND epoch=1),
  wrap_iv BLOB NOT NULL CHECK(typeof(wrap_iv)='blob' AND length(wrap_iv)=12),
  wrapped_key BLOB NOT NULL CHECK(typeof(wrapped_key)='blob' AND length(wrapped_key)=48)
);
CREATE TABLE reflect_entry (
  owner TEXT NOT NULL REFERENCES reflect_vault(owner),
  entry TEXT NOT NULL CHECK(length(entry) BETWEEN 1 AND 128),
  revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision BETWEEN 1 AND 9007199254740991),
  deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1)),
  iv BLOB,
  ciphertext BLOB,
  PRIMARY KEY(owner,entry),
  CHECK((deleted=1 AND iv IS NULL AND ciphertext IS NULL) OR
        (deleted=0 AND typeof(iv)='blob' AND length(iv)=12 AND
         typeof(ciphertext)='blob' AND length(ciphertext) BETWEEN 17 AND 60016))
);

CREATE TABLE reflect_handoff_v2(code_hash TEXT PRIMARY KEY NOT NULL CHECK(length(code_hash)=64 AND code_hash NOT GLOB '*[^0-9a-f]*'),subject TEXT NOT NULL,source_ref TEXT NOT NULL CHECK(length(source_ref)=64 AND source_ref NOT GLOB '*[^0-9a-f]*'),challenge TEXT NOT NULL CHECK(length(challenge)=64 AND challenge NOT GLOB '*[^0-9a-f]*'),audience TEXT NOT NULL,expires INTEGER NOT NULL CHECK(typeof(expires)='integer' AND expires BETWEEN 1 AND 9007199254740991));
CREATE TABLE reflect_session(token_hash TEXT PRIMARY KEY NOT NULL CHECK(length(token_hash)=64 AND token_hash NOT GLOB '*[^0-9a-f]*'),subject TEXT NOT NULL,source_ref TEXT NOT NULL CHECK(length(source_ref)=64 AND source_ref NOT GLOB '*[^0-9a-f]*'),audience TEXT NOT NULL,expires INTEGER NOT NULL CHECK(typeof(expires)='integer' AND expires BETWEEN 1 AND 9007199254740991));
CREATE INDEX reflect_session_expiry ON reflect_session(expires);
CREATE INDEX reflect_handoff_v2_expiry ON reflect_handoff_v2(expires);
