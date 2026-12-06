"""Real SQLite sandbox consent constraints; no external resources."""
import pathlib
import sqlite3
import unittest
from datetime import datetime
SCHEMA=pathlib.Path(__file__).with_name("plus-trial-sandbox-schema.sql").read_text()
DAY=86400000
NOW=int(datetime.fromisoformat("2026-12-06T10:00:00+00:00").timestamp()*1000)
BILL=int(datetime.fromisoformat("2026-12-14T00:00:00+02:00").timestamp()*1000)
class SandboxTrialSchema(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(":memory:")
        self.db.executescript(SCHEMA)
    def tearDown(self):
        self.db.close()
    def insert(self,member="trial-qa-fixture-123",ref="ref_test1",quote="quote_test1",notice="notice_test1",plan="monthly",amount=16182,bill=BILL,date="2026-12-14"):
        self.db.execute("INSERT INTO kin_sandbox_trial_reservations VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",(member,ref,quote,plan,amount,"oppel-trial-v1-2026-12-06",NOW,NOW,notice,NOW+600000,bill,date))
    def test_isolated_monthly_annual(self):
        self.insert()
        self.insert("trial-qa-fixture-456","ref_test2","quote_test2","notice_test2","annual",161982)
        self.assertEqual(self.db.execute("SELECT plan,recurring_minor FROM kin_sandbox_trial_reservations ORDER BY plan").fetchall(),[("annual",161982),("monthly",16182)])
    def test_duplicate_identity_and_evidence_rejected(self):
        self.insert()
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert(ref="ref_test2",quote="quote_test2",notice="notice_test2")
        with self.assertRaises(sqlite3.IntegrityError):
            self.insert("trial-qa-fixture-456","ref_test3","quote_test3","notice_test1")
    def test_invalid_timing_and_identity_rejected(self):
        for kwargs in [{"bill":BILL-DAY,"date":"2026-12-13"},{"bill":BILL+1_000},{"date":"2026-12-13"},{"member":"real_customer_123456"}]:
            with self.assertRaises(sqlite3.IntegrityError):
                self.insert(**kwargs)
    def test_terms_immutable(self):
        self.insert()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE kin_sandbox_trial_reservations SET recurring_minor=500")
if __name__=="__main__":
    unittest.main()
