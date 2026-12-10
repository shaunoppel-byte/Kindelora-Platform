-- Additive operator-only GP-24 replay checkpoint. No commercial writes.
-- Seed each source at its explicitly approved normal scan cutover.
CREATE TABLE IF NOT EXISTS founder_alert_replay_checkpoint (
 source TEXT PRIMARY KEY NOT NULL CHECK(source IN ('initial','conversion','trial')),
 cutover_ms INTEGER NOT NULL CHECK(typeof(cutover_ms)='integer' AND cutover_ms>=0),
 next_ms INTEGER NOT NULL CHECK(typeof(next_ms)='integer' AND next_ms>=cutover_ms),
 horizon_ms INTEGER NOT NULL CHECK(typeof(horizon_ms)='integer' AND horizon_ms>=next_ms),
 generation INTEGER NOT NULL DEFAULT 0 CHECK(typeof(generation)='integer' AND generation>=0),
 updated_ms INTEGER NOT NULL CHECK(typeof(updated_ms)='integer' AND updated_ms>=horizon_ms)
);
CREATE TRIGGER IF NOT EXISTS founder_alert_replay_transition
BEFORE UPDATE ON founder_alert_replay_checkpoint
WHEN NEW.source IS NOT OLD.source OR NEW.cutover_ms IS NOT OLD.cutover_ms OR NEW.updated_ms<OLD.updated_ms
 OR NOT ((NEW.generation=OLD.generation AND NEW.horizon_ms=OLD.horizon_ms AND NEW.next_ms>=OLD.next_ms)
 OR (NEW.generation=OLD.generation+1 AND OLD.next_ms=OLD.horizon_ms AND NEW.next_ms=OLD.cutover_ms AND NEW.horizon_ms>=OLD.horizon_ms))
BEGIN SELECT RAISE(ABORT,'invalid founder alert replay transition'); END;
