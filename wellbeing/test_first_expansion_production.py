import importlib
import json
import unittest
from first_expansion_release_policy import release_mode,installed_required,STRICT,CONTENT
from unittest.mock import patch
from additive_catalogue_transport import Snapshot,sha
release=importlib.import_module("publish-first-expansion-production")
def row(sid):
    return {"id":sid,"title":sid,"duration":120,"approved":True}
def snap(rows):
    raw=json.dumps({"approved":True,"sessions":rows}).encode()
    return Snapshot(raw,'"'+("a"*32)+'"',"application/json",{})
class ProductionTests(unittest.TestCase):
    def setUp(self):
        self.rows=[row(s) for s in ("breathe-01","sleep-01","reset-01","meditate-01","daily-calm-01","soundscapes-01")]
        self.old=snap(self.rows)
        self.new=snap(self.rows+[row(s) for s in release.IDS])
    def test_exact_additive_three(self):
        with patch.multiple(release,BASELINE=sha(self.old.raw),EXPANDED=sha(self.new.raw)):
            self.assertEqual([r["id"] for r in release.check_catalogues(self.old,self.new)],list(release.IDS))
    def test_unexpected_catalogue_pins_rejected(self):
        with self.assertRaises(ValueError): release.check_catalogues(self.old,self.new)
    def test_existing_entry_replacement_rejected_even_with_matching_hashes(self):
        bad=snap([{**self.rows[0],"title":"changed"}]+self.rows[1:]+[row(s) for s in release.IDS])
        with patch.multiple(release,BASELINE=sha(self.old.raw),EXPANDED=sha(bad.raw)):
            with self.assertRaises(ValueError): release.check_catalogues(self.old,bad)
    def test_wrong_addition_rejected(self):
        bad=snap(self.rows+[row(s) for s in ("soundscapes-02","soundscapes-03","sleep-02")])
        with patch.multiple(release,BASELINE=sha(self.old.raw),EXPANDED=sha(bad.raw)):
            with self.assertRaises(ValueError): release.check_catalogues(self.old,bad)
class ReleaseScopeTests(unittest.TestCase):
    def test_strict_requires_installed_acceptance(self):
        self.assertTrue(installed_required(release_mode(STRICT)))
    def test_explicit_content_release_defers_installation_only(self):
        self.assertFalse(installed_required(release_mode(CONTENT)))
    def test_unknown_or_missing_confirmation_rejected(self):
        for v in ("","true","content-release",CONTENT+" "):
            with self.assertRaises(ValueError): release_mode(v)
    def test_unknown_mode_rejected(self):
        with self.assertRaises(ValueError): installed_required("skip")
if __name__=="__main__": unittest.main()
