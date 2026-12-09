import unittest
from production_commercial_binding import proof,equal,pages_db,Blocked
A="a"*32;B="b"*32;D="12345678-1234-1234-1234-123456789abc";E="22345678-1234-1234-1234-123456789abc"
class Binding(unittest.TestCase):
    def test_digest_scopes_and_normalization(self):
        p=proof(A,D,"1:1")
        self.assertTrue(equal(p,proof(A.upper(),D.upper(),"1:1")))
        for other in (proof(B,D,"1:1"),proof(A,E,"1:1"),proof(A,D,"1:2"),"",None): self.assertFalse(equal(p,other))
        with self.assertRaises(Blocked):proof(A,"invalid","1:1")
    def test_production_and_preview_isolation(self):
        sha="c"*40
        project={"production_branch":"main","canonical_deployment":{"id":D,"environment":"production","deployment_trigger":{"metadata":{"branch":"main","commit_hash":sha}},"latest_stage":{"name":"deploy","status":"success"}},"deployment_configs":{"production":{"d1_databases":{"DB":{"id":D}}},"preview":{"d1_databases":{"DB":{"id":E}}}}}
        self.assertEqual(pages_db(project,sha),D)
        with self.assertRaises(Blocked):pages_db(project,"d"*40)
        project["deployment_configs"]["preview"]["d1_databases"]["DB"]["id"]=D
        with self.assertRaises(Blocked):pages_db(project,sha)
