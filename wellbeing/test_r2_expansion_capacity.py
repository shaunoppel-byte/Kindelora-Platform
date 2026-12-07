import importlib
import unittest
capacity=importlib.import_module("read-r2-expansion-capacity")
def data():
    return {"data":{"viewer":{"accounts":[{"r2OperationsAdaptiveGroups":[{"sum":{"requests":100}}],"r2StorageAdaptiveGroups":[{"dimensions":{"bucketName":name},"max":{"payloadSize":1000,"metadataSize":10,"objectCount":1,"uploadCount":0}} for name in ("kindelora-wellbeing-preview","kindelora-wellbeing-production")]}]}}}
class CapacityTests(unittest.TestCase):
    def test_valid_metrics_never_grant_write_permission(self):
        r=capacity.summarize(data())
        self.assertEqual(r["sumObservedPeakBytesPerBucket"],2020)
        self.assertEqual(r["observedTotalRequests"],100)
        self.assertTrue(r["indicativeStorageWithinAllowance"])
        self.assertFalse(r["billingHeadroomCertified"])
        self.assertFalse(r["automaticTransferAuthorized"])
    def test_missing_and_malformed_data_block(self):
        for p in ({},{"errors":[{"message":"denied"}]}, {"data":{"viewer":{"accounts":[]}}}):
            with self.assertRaises(ValueError): capacity.summarize(p)
    def test_missing_expected_bucket_blocks(self):
        p=data();p["data"]["viewer"]["accounts"][0]["r2StorageAdaptiveGroups"].pop()
        with self.assertRaises(ValueError): capacity.summarize(p)
    def test_large_observed_usage_does_not_pass(self):
        p=data();a=p["data"]["viewer"]["accounts"][0]
        a["r2OperationsAdaptiveGroups"][0]["sum"]["requests"]=1_000_000
        a["r2StorageAdaptiveGroups"][0]["max"]["payloadSize"]=10_000_000_000
        r=capacity.summarize(p)
        self.assertFalse(r["indicativeStorageWithinAllowance"])
        self.assertFalse(r["indicativeAllOperationsWithinClassAAllowance"])
        self.assertFalse(r["automaticTransferAuthorized"])
    def test_rest_storage_reports_snapshot_not_billing(self):
        r=capacity.summarize_rest_storage({"success":True,"result":{"standard":{"published":{"payloadSize":1000,"metadataSize":10},"uploaded":{"payloadSize":200,"metadataSize":2}}}})
        self.assertEqual(r["currentStoragePlusReserveBytes"],150001212)
        self.assertTrue(r["storageSnapshotOnly"])
    def test_missing_storage_state_not_assumed_zero(self):
        for p in ({"success":False},{"success":True,"result":{"standard":{"published":{"payloadSize":1000,"metadataSize":10}}}}):
            with self.assertRaises(ValueError): capacity.summarize_rest_storage(p)
    def test_operations_can_be_read_without_storage_dataset(self):
        p=data()
        del p["data"]["viewer"]["accounts"][0]["r2StorageAdaptiveGroups"]
        self.assertEqual(capacity.summarize_operations(p)["observedTotalRequests"],100)
        self.assertNotIn("r2StorageAdaptiveGroups",capacity.OPERATIONS_QUERY)
        self.assertEqual(capacity.OPERATIONS_QUERY.count("{"),capacity.OPERATIONS_QUERY.count("}"))
    def test_invalid_operation_metrics_fail_closed(self):
        p=data()
        p["data"]["viewer"]["accounts"][0]["r2OperationsAdaptiveGroups"][0]["sum"]["requests"]=-1
        with self.assertRaises(ValueError): capacity.summarize_operations(p)
    def test_settings_distinguishes_disabled_from_missing(self):
        node={"enabled":False,"maxDuration":86400,"maxPageSize":1000,"notOlderThan":2678400}
        p={"data":{"viewer":{"accounts":[{"settings":{"r2OperationsAdaptiveGroups":node}}]}}}
        self.assertFalse(capacity.summarize_settings(p)["enabled"])
        del node["enabled"]
        with self.assertRaises(ValueError): capacity.summarize_settings(p)
    def test_billing_usage_reports_quantities_without_certifying_capacity(self):
        row={"x_ProductFamilyName":"R2","x_BillableMetricId":"r2_class_a","ConsumedUnit":"Requests","ChargePeriodStart":"2026-12-01T00:00:00Z","ChargePeriodEnd":"2026-12-02T00:00:00Z","ConsumedQuantity":25}
        p={"success":True,"result":[row,dict(row,ChargePeriodStart="2026-12-02T00:00:00Z",ChargePeriodEnd="2026-12-03T00:00:00Z",ConsumedQuantity=30),dict(row,x_ProductFamilyName="Workers")]}
        result=capacity.summarize_billing_usage(p)
        self.assertEqual(result["reportedR2Metrics"][0]["reportedQuantity"],55)
        self.assertEqual(result["reportedR2Metrics"][0]["reportedDays"],2)
        self.assertFalse(result["billingHeadroomCertified"])
        self.assertFalse(result["automaticTransferAuthorized"])
        for rows in ([],[dict(row,x_ProductFamilyName="Workers")],[row,row],[dict(row,ConsumedQuantity=None)],[dict(row,ChargeClass="Correction")]):
            with self.assertRaises(ValueError): capacity.summarize_billing_usage({"success":True,"result":rows})
    def test_daily_windows_disjoint_and_complete(self):
        import datetime as dt
        start=dt.datetime(2026,12,1,tzinfo=dt.timezone.utc)
        end=dt.datetime(2026,12,7,18,22,tzinfo=dt.timezone.utc)
        windows=list(capacity.daily_windows(start,end))
        self.assertEqual(len(windows),7)
        self.assertEqual(windows[0][0],start)
        self.assertEqual(windows[-1][1],end)
        self.assertTrue(all(a[1]==b[0] for a,b in zip(windows,windows[1:])))
        report=capacity.summarize_daily(windows,[100]*7)
        self.assertEqual(report["observedTotalRequests"],700)
        self.assertFalse(report["automaticTransferAuthorized"])
        with self.assertRaises(ValueError): capacity.summarize_daily(windows,[100]*6)
    def test_daily_aggregate_is_explicit_not_assumed_zero(self):
        p={"data":{"viewer":{"accounts":[{"r2OperationsAdaptiveGroups":[{"sum":{"requests":0}}]}]}}}
        self.assertEqual(capacity.daily_total(p),0)
        p["data"]["viewer"]["accounts"][0]["r2OperationsAdaptiveGroups"]=[]
        with self.assertRaises(ValueError): capacity.daily_total(p)
        self.assertIn("datetime_lt",capacity.DAILY_OPERATIONS_QUERY)
        self.assertNotIn("dimensions",capacity.DAILY_OPERATIONS_QUERY)
if __name__=="__main__": unittest.main()
