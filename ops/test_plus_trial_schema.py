"""Exercise trial reservation constraints in isolated real SQLite, no customer data."""
import pathlib
import sqlite3
import unittest

SCHEMA = pathlib.Path(__file__).with_name("plus-trial-schema.sql").read_text()
DAY = 86400000
START = 1796551200000

class TrialSchemaTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("PRAGMA foreign_keys=ON")
        self.db.executescript("CREATE TABLE members(id TEXT PRIMARY KEY); INSERT INTO members VALUES ('m1'),('m2');")
        self.db.executescript(SCHEMA)
    def tearDown(self):
        self.db.close()
    def reserve(self, member="m1", ref="trial1", quote="q1", plan="monthly", amount=15999, earliest=START+8*DAY):
        self.db.execute("""INSERT INTO plus_trial_reservations
          (member_id,reference,quote_ref,plan,currency,recurring_minor,terms_version,accepted_ms,notice_ms,billing_date,earliest_charge_ms)
          VALUES (?,?,?,?,'ZAR',?,'oppel-trial-v1-2026-12-06',?,?,?,?)""",
          (member,ref,quote,plan,amount,START,START,"2026-12-14",earliest))
    def activate(self, member="m1", token="verified-provider-token", start=START):
        self.db.execute("""UPDATE plus_trial_reservations SET status='trialing',
          provider_mandate_ref=?,trial_start_ms=?,trial_end_ms=? WHERE member_id=?""",
          (token,start,start+7*DAY,member))
    def test_monthly_and_annual_separate_exact_amounts(self):
        self.reserve()
        self.reserve("m2","trial2","q2","annual",159999)
        self.assertEqual(self.db.execute("SELECT plan,recurring_minor,status FROM plus_trial_reservations ORDER BY member_id").fetchall(),
                         [("monthly",15999,"reserved"),("annual",159999,"reserved")])
    def test_repeat_trial_rejected(self):
        self.reserve()
        with self.assertRaises(sqlite3.IntegrityError):
            self.reserve(ref="trial2",quote="q2")
    def test_duplicate_quote_rejected(self):
        self.reserve()
        with self.assertRaises(sqlite3.IntegrityError):
            self.reserve("m2","trial2","q1")
    def test_early_billing_rejected(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.reserve(earliest=START+7*DAY-1)
    def test_reservation_cannot_become_trial_without_mandate(self):
        self.reserve()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE plus_trial_reservations SET status='trialing'")
    def test_exact_seven_days_and_late_setup_rejected(self):
        self.reserve()
        with self.assertRaises(sqlite3.IntegrityError):
            self.activate(start=START+2*DAY)
        self.activate()
        self.assertEqual(self.db.execute("SELECT trial_end_ms-trial_start_ms FROM plus_trial_reservations").fetchone()[0],7*DAY)
    def test_immutable_amount(self):
        self.reserve()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE plus_trial_reservations SET recurring_minor=1,status='expired'")
    def test_cancel_requires_request_then_provider_confirmation(self):
        self.reserve()
        self.activate()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE plus_trial_reservations SET status='cancelled'")
        self.db.execute("UPDATE plus_trial_reservations SET status='cancel_pending',cancel_requested_ms=?",(START+DAY,))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE plus_trial_reservations SET status='cancelled'")
        self.db.execute("UPDATE plus_trial_reservations SET status='cancelled',provider_cancelled_ms=?",(START+DAY,))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE plus_trial_reservations SET status='trialing'")
    def test_cancel_before_activation_cannot_reactivate(self):
        self.reserve()
        self.db.execute("UPDATE plus_trial_reservations SET status='cancel_pending',cancel_requested_ms=?",(START,))
        with self.assertRaises(sqlite3.IntegrityError):
            self.activate()
    def test_checkout_cannot_erase_trial_history(self):
        self.reserve()
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM plus_trial_reservations")
    def test_schema_is_additive(self):
        self.db.executescript(SCHEMA)
        self.assertEqual(self.db.execute("SELECT count(*) FROM members").fetchone()[0],2)

if __name__ == "__main__":
    unittest.main()
