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
if __name__=="__main__": unittest.main()
