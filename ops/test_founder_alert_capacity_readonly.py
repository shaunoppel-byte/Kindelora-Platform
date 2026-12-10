import unittest
from founder_alert_capacity_readonly import inventory,usage,recovery
from plus_trial_release_preflight import Blocked
class CapacityTests(unittest.TestCase):
    def test_inventory_and_free_per_database_limit(self):
        rows=[{"uuid":"prod","file_size":100000},{"uuid":"sandbox","file_size":1000000}]
        r=inventory(rows,"prod")
        self.assertEqual(r["visibleAccountStorageBytes"],1100000)
        self.assertTrue(r["indicativeStorageWithinFreeLimits"])
        rows[0]["file_size"]=500000000
        self.assertFalse(inventory(rows,"prod")["indicativeStorageWithinFreeLimits"])
    def test_missing_size_identity_or_duplicate_is_not_zero(self):
        for rows in ([],[{"uuid":"prod"}],[{"uuid":"other","file_size":0}],[{"uuid":"prod","file_size":0}]*2):
            with self.assertRaises(Blocked):inventory(rows,"prod")
    def test_daily_usage_sums_all_including_deleted_database(self):
        rows=[{"database_id":"prod","rows_read":100,"rows_written":200},{"database_id":"deleted","rows_read":300,"rows_written":400}]
        self.assertEqual(usage(rows)["observedRowsWrittenToday"],600)
        self.assertTrue(usage(rows)["indicativeDailyHeadroom"])
        rows[1]["rows_written"]=100000
        self.assertFalse(usage(rows)["indicativeDailyHeadroom"])
    def test_unavailable_or_truncated_usage_fails_closed(self):
        for rows in ([],[{"database_id":"prod","rows_read":0}],[{"database_id":"prod","rows_read":0,"rows_written":0}]*1000):
            with self.assertRaises(Blocked):usage(rows)
    def test_bookmark_presence_never_exports_value(self):
        self.assertIs(recovery({"bookmark":"fixture-000001"}),True)
        for value in ({},{"bookmark":""},{"bookmark":"bad bookmark"}):
            with self.assertRaises(Blocked):recovery(value)
if __name__=="__main__":unittest.main()
