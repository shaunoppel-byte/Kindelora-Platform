import importlib
import json
import unittest
qa=importlib.import_module("reproduce-official-dvids")
class OfficialPinTests(unittest.TestCase):
    def setUp(self):
        self.data=json.loads((qa.qa.ROOT/"official-dvids-technical-evidence.json").read_text())
        self.pin=self.data["recordings"][0]
        self.result={**self.pin,"individualPublicDomainDeclarationVerified":True,"publisherFilenameMatched":True}
    def test_exact_unapproved_source(self):
        qa.verify(self.result,self.pin)
    def test_source_drift_refused(self):
        for k,v in (("sourceBytes",1),("sourceSha256","a"*64),("duration",2),("silenceEvents",1000),("fullDecodeVerified",False)):
            with self.assertRaises(ValueError): qa.verify({**self.result,k:v},self.pin)
    def test_missing_provenance_refused(self):
        for k in ("independentPublisherFilenameVerified","individualPublicDomainDeclarationVerified","publisherFilenameMatched"):
            with self.assertRaises(ValueError): qa.verify({**self.result,k:False},self.pin)
    def test_no_release_or_browser_approval_in_pins(self):
        for k in ("approved","commercialRightsVerified"):
            with self.assertRaises(ValueError): qa.verify({**self.result,k:True},self.pin)
        with self.assertRaises(ValueError): qa.verify(self.result,{**self.pin,"browserPlaybackVerified":True})
    def test_exact_seven_distinct_candidates(self):
        pins=self.data["recordings"]
        self.assertEqual(self.data["workflowRun"],47639740063)
        self.assertEqual(len(pins),7)
        self.assertEqual(len({p["candidate"] for p in pins}),7)
        self.assertEqual(len({p["sourceSha256"] for p in pins}),7)
        self.assertEqual({c:sum(p["category"]==c for p in pins) for c in ("breathe","sleep","reset")},{"breathe":4,"sleep":2,"reset":1})
if __name__=="__main__": unittest.main()
