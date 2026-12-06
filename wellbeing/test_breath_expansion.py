import importlib
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch
qa=importlib.import_module("qa-breath-expansion")
def pin():
    return {"candidate":"yonten-breath","sourceSha256":"a"*64,"archiveSha1":"b"*40,"sourceBytes":123,"duration":739.314938,"attachedCoverImages":1,"fullDecodeVerified":True,"approved":False,"commercialRightsVerified":False}
class BreathExpansionTests(unittest.TestCase):
    def test_exact_unapproved_source(self):
        qa.verify_pin(pin(),pin())
    def test_changed_source_refused(self):
        for k,v in (("sourceBytes",124),("sourceSha256","c"*64),("archiveSha1","d"*40),("duration",740),("attachedCoverImages",0),("fullDecodeVerified",False)):
            with self.assertRaises(ValueError): qa.verify_pin({**pin(),k:v},pin())
    def test_never_infer_approval(self):
        for k in ("approved","commercialRightsVerified"):
            with self.assertRaises(ValueError): qa.verify_pin({**pin(),k:True},pin())
            with self.assertRaises(ValueError): qa.verify_pin(pin(),{**pin(),k:True})
    def test_existing_destination_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            src=pathlib.Path(d)/"original.mp3";dst=pathlib.Path(d)/"candidate.mp3"
            src.write_bytes(b"original");dst.write_bytes(b"existing")
            with patch.object(qa,"probe") as probe:
                with self.assertRaises(ValueError): qa.remux(src,dst)
                probe.assert_not_called()
            self.assertEqual(dst.read_bytes(),b"existing")
    def test_candidate_register_is_bounded_and_unapproved(self):
        reg=json.loads((qa.cc0.ROOT/"breath-expansion-next.json").read_text())
        self.assertEqual(reg["baseline"]["count"],12)
        self.assertEqual(len(reg["guided"]),6)
        self.assertEqual(len({r["candidate"] for r in reg["guided"]}),6)
        self.assertTrue(all(r["approved"] is False and r["commercialRightsVerified"] is False for r in reg["guided"]))
if __name__=="__main__": unittest.main()
