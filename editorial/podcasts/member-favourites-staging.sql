-- Staging only; do not apply to production without release approval.
CREATE TABLE IF NOT EXISTS member_content_favourites (member_id TEXT NOT NULL, content_id TEXT NOT NULL, PRIMARY KEY(member_id,content_id), FOREIGN KEY(member_id) REFERENCES members(id) ON DELETE CASCADE);
