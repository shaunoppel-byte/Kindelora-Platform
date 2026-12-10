-- GP-24 operator-approved additive schema; no automatic migration or payment writes.
-- The operator seeds each source with an explicit reviewed UTC cutover in ms.
-- No default start: a missing checkpoint must never silently discard acquisitions.
CREATE TABLE IF NOT EXISTS founder_alert_scan_checkpoint (
 source TEXT PRIMARY KEY NOT NULL CHECK(source IN ('initial','conversion','trial')),
 cutover_ms INTEGER NOT NULL CHECK(typeof(cutover_ms)='integer' AND cutover_ms>=0),
 next_ms INTEGER NOT NULL CHECK(typeof(next_ms)='integer' AND next_ms>=cutover_ms),
 updated_ms INTEGER NOT NULL CHECK(typeof(updated_ms)='integer' AND updated_ms>=next_ms)
);
CREATE TRIGGER IF NOT EXISTS founder_alert_checkpoint_monotonic
BEFORE UPDATE ON founder_alert_scan_checkpoint
WHEN NEW.source IS NOT OLD.source OR NEW.cutover_ms IS NOT OLD.cutover_ms OR NEW.next_ms<OLD.next_ms OR NEW.updated_ms<OLD.updated_ms
BEGIN SELECT RAISE(ABORT,'invalid founder alert checkpoint transition'); END;
