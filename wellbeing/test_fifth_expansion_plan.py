import importlib
import json
import unittest
from unittest.mock import patch
from additive_catalogue_transport import sha, Snapshot, catalogue
import fifth_expansion_plan as plan
publisher=importlib.import_module("publish-fifth-expansion-production")
def row(sid):
    return {"id":sid,"title":sid,"duration":120,"approved":True}
def snap(raw):
    return Snapshot(raw,'"'+("a"*32)+'"',"application/json",{})
class FifthExpansionTests(unittest.TestCase):
    def setUp(self):
        ids=["breathe-01","sleep-01","reset-01","meditate-01","daily-calm-01","soundscapes-01","soundscapes-02","soundscapes-03","soundscapes-04","soundscapes-05","soundscapes-06","soundscapes-07","soundscapes-08"]
        self.old=json.dumps({"approved":True,"sessions":[row(s) for s in ids]}).encode()
        self.rows=[row("soundscapes-09")]
    def test_exact_append_and_production_validation(self):
        with patch.object(plan,"BASELINE",sha(self.old)),patch.object(publisher,"BASELINE",sha(self.old)):
            raw=plan.proposed(self.old,self.rows)
            self.assertEqual(len(catalogue(raw)["sessions"]),14)
            self.assertEqual(catalogue(raw)["sessions"][:-1],catalogue(self.old)["sessions"])
            self.assertEqual(publisher.check_catalogues(snap(self.old),snap(raw),self.rows),self.rows)
    def test_wrong_baseline_rejected(self):
        with self.assertRaises(ValueError): plan.proposed(self.old,self.rows)
    def test_wrong_id_and_duplicates_rejected(self):
        with patch.object(plan,"BASELINE",sha(self.old)):
            for rows in ([row("soundscapes-04")],[row("sleep-02")],self.rows*2):
                with self.assertRaises(ValueError): plan.proposed(self.old,rows)
    def test_mismatching_preview_bytes_rejected(self):
        with patch.object(plan,"BASELINE",sha(self.old)),patch.object(publisher,"BASELINE",sha(self.old)):
            raw=plan.proposed(self.old,self.rows)
            with self.assertRaises(ValueError): publisher.check_catalogues(snap(self.old),snap(raw+b" "),self.rows)
if __name__=="__main__": unittest.main()
