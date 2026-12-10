import sqlite3, unittest
from founder_alert_production_provision import provision,CONFIRM
from founder_alert_production_readonly import FLAGS
from plus_trial_release_preflight import Blocked
from test_founder_alert_production_readonly import project,SHA
class ProvisionTests(unittest.TestCase):
    def setUp(self):
        self.p=project()
        self.db=sqlite3.connect(":memory:")
        self.writes=0
        self.db.executescript("CREATE TABLE protected_payment_fixture(id INTEGER PRIMARY KEY); INSERT INTO protected_payment_fixture VALUES(1);")
    def tearDown(self):self.db.close()
    def execute(self,db,sql):
        if sql.startswith("SELECT "):
            self.db.row_factory=sqlite3.Row
            return [{"success":True,"results":[dict(r) for r in self.db.execute(sql)]}]
        self.writes+=1
        self.db.executescript(sql)
        return [{"success":True,"results":[]}]
    def apply(self,confirmation=CONFIRM,physical=lambda db:True):
        return provision(lambda:self.p,physical,self.execute,SHA,confirmation)
    def test_additive_schema_and_idempotent_retry(self):
        r=self.apply()
        self.assertEqual(r["before"]["exact"],0)
        self.assertEqual(r["after"]["exact"],8)
        self.assertEqual(self.writes,3)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM founder_subscriber_alert_outbox").fetchone()[0],0)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM founder_alert_scan_checkpoint").fetchone()[0],0)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM founder_alert_replay_checkpoint").fetchone()[0],0)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM protected_payment_fixture").fetchone()[0],1)
        self.apply()
        self.assertEqual(self.writes,3)
    def test_confirmation_identity_and_flags_fail_closed(self):
        with self.assertRaises(Blocked):self.apply("wrong")
        with self.assertRaises(Blocked):self.apply(physical=lambda db:False)
        self.p["deployment_configs"]["production"]["env_vars"][FLAGS[0]]={"type":"plain_text","value":"true"}
        with self.assertRaises(Blocked):self.apply()
        self.assertEqual(self.writes,0)
    def test_schema_conflict_fails_closed(self):
        self.db.execute("CREATE TABLE founder_subscriber_alert_outbox(id TEXT)")
        with self.assertRaises(Blocked):self.apply()
        self.assertEqual(self.writes,0)
    def test_concurrent_change_before_write_fails_closed(self):
        original=self.p
        calls=[0]
        def changed():
            calls[0]+=1
            if calls[0]==1:return original
            p=project()
            p["deployment_configs"]["production"]["env_vars"]["OTHER"]={"type":"plain_text","value":"changed"}
            return p
        with self.assertRaises(Blocked):provision(changed,lambda db:True,self.execute,SHA,CONFIRM)
        self.assertEqual(self.writes,0)
if __name__=="__main__":unittest.main()
