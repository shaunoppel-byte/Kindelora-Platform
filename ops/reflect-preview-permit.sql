-- Synthetic preview DB only. No permit is granted by creating this table.
CREATE TABLE IF NOT EXISTS reflect_preview_permit (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 origin TEXT NOT NULL,
 issued_ms INTEGER NOT NULL,
 expires_ms INTEGER NOT NULL CHECK(expires_ms>issued_ms AND expires_ms-issued_ms<=3600000)
);
