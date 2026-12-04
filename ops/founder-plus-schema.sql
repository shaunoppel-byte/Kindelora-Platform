-- Explicit operator-only schema; not an automatic migration.
CREATE TABLE IF NOT EXISTS plus_complimentary_grants (
 member_id TEXT NOT NULL REFERENCES members(id),
 brand TEXT NOT NULL CHECK(brand='KIN'),
 granted_at TEXT NOT NULL,
 granted_by TEXT NOT NULL,
 revoked_at TEXT,
 PRIMARY KEY(member_id,brand)
);
