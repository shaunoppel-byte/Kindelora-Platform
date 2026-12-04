import os,re,sqlite3,time,unittest
from pathlib import Path
from importlib import import_module
q=import_module("temporary-production-qa")
ROOT=Path(__file__).resolve().parents[1]
CONFIG={"production":{"d1_databases":{"DB":{"id":"11111111-1111-1111-1111-111111111111"}},"env_vars":{"MEMBER_AUTH_ENABLED":{"type":"plain_text","value":"true"}}},"preview":{"d1_databases":{"DB":{"id":"22222222-2222-2222-2222-222222222222"}}}}
class FixtureDB(q.TemporaryQA):
    def __init__(self):
        self.target=q.bound_db(CONFIG);self.prefix=q.run_prefix({"GITHUB_RUN_ID":"12345","GITHUB_RUN_ATTEMPT":"1"});self.issued={}
        self.db=sqlite3.connect(":memory:");self.db.row_factory=sqlite3.Row
        for path in ("0001_member_identity.sql","0001_plus_persistence.sql","20261123_plus_payfast_recurring_linkage.sql"):
            self.db.executescript((ROOT/"migrations"/path).read_text())
        self.db.execute("INSERT INTO members(id,email_normalized,password_salt,password_hash,email_verified_at) VALUES(?,?,?,?,?)",("ordinary-member","normal@example.invalid","salt","hash",q.now_iso()))
    def query(self,sql,params=()):
        before=self.db.total_changes;cur=self.db.execute(sql,params)
        return {"success":True,"results":[dict(row) for row in cur.fetchall()],"meta":{"changes":self.db.total_changes-before}}
    def login(self,member,credential,expected_expiry):
        # Offline fixture orchestration test only. Real one-use redemption is
        # independently exercised by the JS contract and live production QA.
        rows=self.rows("SELECT password_hash FROM members WHERE id=?",(member,))
        assert rows==[{"password_hash":q.credential_digest(member,credential)}]
        self.write("UPDATE members SET password_salt=?,password_hash=? WHERE id=?",("qa-consumed:"+"c"*64,"d"*64,member),1)
        token=("a" if member.endswith("-free") else "b")*64
        self.write("INSERT INTO member_sessions(token_hash,member_id,expires_at) VALUES(?,?,?)",(token,member,expected_expiry),1)
        return token
class TemporaryQATests(unittest.TestCase):
    def setUp(self): self.fixture=FixtureDB()
    def tearDown(self): self.fixture.db.close()
    def test_scoped_nonbillable_membership_and_exact_cleanup(self):
        f=self.fixture;tokens=f.provision(CONFIG)
        self.assertNotEqual(tokens["QA_PROD_FREE_SESSION"],tokens["QA_PROD_PLUS_SESSION"])
        self.assertEqual(f.count("SELECT COUNT(*) AS n FROM members"),3)
        self.assertEqual(f.count("SELECT COUNT(*) AS n FROM plus_subscriptions"),1)
        for table in ("plus_orders","plus_payment_events","plus_payfast_recurring_links","plus_payfast_renewal_events"):
            self.assertEqual(f.count("SELECT COUNT(*) AS n FROM "+table),0)
        counts=(ROOT/"functions/api/member/executive-member-count.js").read_text()
        sql=re.search(r"`(SELECT m.id,.*?)`",counts,re.S).group(1)
        self.assertEqual([r["id"] for r in f.rows(sql,(q.now_iso(),))],["ordinary-member"])
        mrr=(ROOT/"functions/_lib/finance-contracted-mrr.js").read_text()
        sql=re.search(r"`(SELECT s.id AS subscription_id,.*?)`",mrr,re.S).group(1)
        self.assertEqual(f.rows(sql,(q.now_iso(),)),[])
        f.cleanup();f.cleanup()
        self.assertEqual(f.count("SELECT COUNT(*) AS n FROM members"),1)
        self.assertEqual(f.count("SELECT COUNT(*) AS n FROM member_sessions"),0)
        self.assertEqual(f.count("SELECT COUNT(*) AS n FROM plus_customers"),0)
        self.assertEqual(f.count("SELECT COUNT(*) AS n FROM plus_subscriptions"),0)
    def test_refuse_unrelated_or_ambiguous_fixture(self):
        f=self.fixture
        f.db.execute("INSERT INTO members(id,email_normalized,password_salt,password_hash) VALUES(?,?,?,?)",(f.prefix+"malformed","unrelated@example.invalid","salt","hash"))
        with self.assertRaises(ValueError): f.cleanup()
        self.assertEqual(f.count("SELECT COUNT(*) AS n FROM members"),2)
    def test_no_cleanup_if_billing_record_detected(self):
        f=self.fixture;f.provision(CONFIG)
        customer=f.rows("SELECT id FROM plus_customers")[0]["id"]
        f.db.execute("INSERT INTO plus_orders(id,customer_id,brand,amount_minor,currency) VALUES(?,?,?,?,?)",("unexpected-order",customer,"KIN",100,"ZAR"))
        with self.assertRaises(ValueError): f.cleanup()
        self.assertEqual(f.count("SELECT COUNT(*) AS n FROM plus_orders"),1)
        self.assertEqual(f.count("SELECT COUNT(*) AS n FROM plus_subscriptions"),1)
    def test_expired_only_reconciliation(self):
        f=self.fixture
        for expires,nonce in [(int(time.time()*1000)-1000,"a"*24),(int(time.time()*1000)+60000,"b"*24)]:
            member=f.prefix+str(expires)+"-"+nonce+"-free"
            f.db.execute("INSERT INTO members(id,email_normalized,password_salt,password_hash,email_verified_at) VALUES(?,?,?,?,?)",(member,member+"@example.invalid","qa-once-v1","e"*64,q.now_iso()))
        f.cleanup(expired=True)
        self.assertEqual(f.count("SELECT COUNT(*) AS n FROM members"),2)
        self.assertEqual(f.count("SELECT COUNT(*) AS n FROM members WHERE id GLOB ?",(f.prefix+"*",)),1)
    def test_schema_failure_identifies_table_without_private_data(self):
        f=self.fixture
        original=f.rows
        def fail(sql,params=()):
            if "FROM plus_customers LIMIT 0" in sql:
                raise RuntimeError("private error detail must never be logged")
            return original(sql,params)
        f.rows=fail
        with self.assertRaisesRegex(ValueError,"^D1 schema probe plus_customers failed$"):
            f.preflight(CONFIG)
        self.assertEqual(f.count("SELECT COUNT(*) AS n FROM members"),1)
    def test_scope_and_payment_gates(self):
        import copy
        config=copy.deepcopy(CONFIG)
        for key in q.LIVE_FLAGS: config["production"]["env_vars"][key]={"type":"plain_text","value":"true"}
        snapshot=copy.deepcopy(config)
        self.assertTrue(q.commercial_status(config))
        self.fixture.preflight(config)
        self.assertEqual(config,snapshot)
        self.assertFalse(q.commercial_status(CONFIG))
        config["production"]["env_vars"]["PAYFAST_LIVE_CHECKOUT_ENABLED"]={"type":"plain_text","value":"unknown"}
        with self.assertRaises(ValueError): self.fixture.preflight(config)
        config=copy.deepcopy(CONFIG);config["preview"]["d1_databases"]=config["production"]["d1_databases"]
        with self.assertRaises(ValueError): q.bound_db(config)
        with self.assertRaises(ValueError): q.run_prefix({"GITHUB_RUN_ID":"../bad","GITHUB_RUN_ATTEMPT":"1"})
        self.assertEqual(self.fixture.count("SELECT COUNT(*) AS n FROM members"),1)
if __name__=="__main__": unittest.main()
