-- Synthetic preview DB only. No permit is granted by creating this table.
CREATE TABLE IF NOT EXISTS reflect_preview_permit (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 origin TEXT NOT NULL,
 issued_ms INTEGER NOT NULL,
 expires_ms INTEGER NOT NULL CHECK(expires_ms>issued_ms AND expires_ms-issued_ms<=3600000)
);

-- Separate enrollment for each deployment and window. Changing or deleting
-- the permit clears the roster. Apply only to a disposable synthetic DB.
CREATE UNIQUE INDEX IF NOT EXISTS reflect_preview_window
 ON reflect_preview_permit(origin,issued_ms,expires_ms);

CREATE TABLE IF NOT EXISTS reflect_preview_accounts (
 member_id TEXT PRIMARY KEY NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 origin TEXT NOT NULL,
 issued_ms INTEGER NOT NULL,
 expires_ms INTEGER NOT NULL,
 FOREIGN KEY(origin,issued_ms,expires_ms)
  REFERENCES reflect_preview_permit(origin,issued_ms,expires_ms) ON DELETE CASCADE
);
