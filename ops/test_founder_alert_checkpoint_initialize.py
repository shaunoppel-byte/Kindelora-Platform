import sqlite3, unittest
from founder_alert_checkpoint_initialize import initialize,parse_cutover,CONFIRM,NORMAL,REPLAY
from founder_alert_production_readonly import FILES,FLAGS
from plus_trial_release_preflight import ROOT,Blocked
from test_founder_alert_production_readonly import project,SHA
CUT="2026-12-10T00:00:00Z"
NOW=1796904000000
class InitTests(unittest.TestCase):
    def setUp(self):
        self.p=project();self.db=sqlite3.connect(":memory:");self.db.row_factory=sqlite3.Row;self.writes=0
        for f in FILES:self.db.executescript((ROOT/f).read_text())
    def tearDown(self):self.db.close()
    def execute(self,db,sql):
        if sql.startswith("SELECT "):return [{"results":[dict(r) for r in self.db.execute(sql)]}]
        self.writes+=1;self.db.execute(sql);return [{"results":[]}]
    def init(self,cut=CUT,confirm=CONFIRM,physical=lambda db:True):
        return initialize(lambda:self.p,physical,self.execute,SHA,confirm,cut,NOW)
    def test_six_exact_seeds_and_idempotent_retry(self):
        r=self.init()
        self.assertEqual((r["normalCheckpoints"],r["replayCheckpoints"],r["outboxEvents"]),(3,3,0))
        self.assertEqual(self.writes,2)
        self.init();self.assertEqual(self.writes,2)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM "+REPLAY+" WHERE generation=0 AND next_ms=cutover_ms AND horizon_ms=cutover_ms").fetchone()[0],3)
    def test_partial_seed_resumes_only_same_cutover(self):
        cut=parse_cutover(CUT,NOW)
        self.db.execute("INSERT INTO "+NORMAL+" VALUES('initial',?,?,?)",(cut,cut,cut))
        with self.assertRaises(Blocked):self.init("2026-12-09T00:00:00Z")
        self.assertEqual(self.writes,0)
        self.init()
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM "+NORMAL).fetchone()[0],3)
    def test_advanced_checkpoint_not_reset(self):
        self.init()
        self.db.execute("UPDATE "+NORMAL+" SET next_ms=next_ms+1,updated_ms=updated_ms+1")
        with self.assertRaises(Blocked):self.init()
        self.assertEqual(self.writes,2)
    def test_nonempty_outbox_blocks(self):
        self.db.execute("INSERT INTO founder_subscriber_alert_outbox(event_key,event_type,occurred_ms,created_ms,recipient,sender,subject,body,next_attempt_ms) VALUES(?,?,?,?,?,?,?,?,?)",("a"*64,"paid",0,0,"a@b.test","c@d.test","test","test",0))
        with self.assertRaises(Blocked):self.init()
        self.assertEqual(self.writes,0)
    def test_invalid_cutover_and_gates_block(self):
        for c in ("2026-12-10", "2026-12-10T00:00:00+02:00","2026-13-10T00:00:00Z","2027-01-01T00:00:00Z","2026-10-01T00:00:00Z"):
            with self.assertRaises(Blocked):self.init(c)
        with self.assertRaises(Blocked):self.init(confirm="no")
        with self.assertRaises(Blocked):self.init(physical=lambda db:False)
        self.p["deployment_configs"]["production"]["env_vars"][FLAGS[0]]={"type":"plain_text","value":"true"}
        with self.assertRaises(Blocked):self.init()
        self.assertEqual(self.writes,0)
    def test_incomplete_schema_blocks(self):
        self.db.execute("DROP TRIGGER founder_alert_replay_transition")
        with self.assertRaises(Blocked):self.init()
        self.assertEqual(self.writes,0)
if __name__=="__main__":unittest.main()
