import importlib
import json
import unittest
qa=importlib.import_module("reproduce-guided-candidates")
def pin():
    return {"candidate":"metta","sourceSha256":"a"*64,"sourceBytes":123,"duration":340.488,"silenceEvents":3,"fullDecodeVerified":True,"approved":False,"commercialRightsVerified":False}
class GuidedPinTests(unittest.TestCase):
    def test_exact_unapproved_master(self):
        qa.verify_pin(pin(),pin())
    def test_changed_master_refused(self):
        for key,val in (("sourceBytes",124),("sourceSha256","b"*64),("duration",341),("silenceEvents",4),("fullDecodeVerified",False)):
            with self.assertRaises(ValueError): qa.verify_pin({**pin(),key:val},pin())
    def test_no_approval_in_either_record(self):
        for key in ("approved","commercialRightsVerified"):
            with self.assertRaises(ValueError): qa.verify_pin({**pin(),key:True},pin())
            with self.assertRaises(ValueError): qa.verify_pin(pin(),{**pin(),key:True})
    def test_actual_evidence_has_six_unique_unapproved_pins(self):
        data=json.loads((qa.qa.ROOT/"guided-acquisition-technical-evidence.json").read_text())
        self.assertEqual(data["workflowRun"],47630659163)
        self.assertEqual(len(data["recordings"]),6)
        self.assertEqual(len({p["candidate"] for p in data["recordings"]}),6)
        for p in data["recordings"]: qa.verify_pin(p,p)
if __name__=="__main__": unittest.main()
