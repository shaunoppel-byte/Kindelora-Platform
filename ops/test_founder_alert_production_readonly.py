import unittest
from founder_alert_production_readonly import expected,compare,inspect,FLAGS
from plus_trial_release_preflight import Blocked
SHA='a'*40
def project():
    return {"production_branch":"main","canonical_deployment":{"latest_stage":{"status":"success"},"deployment_trigger":{"metadata":{"branch":"main","commit_hash":SHA}}},"deployment_configs":{"production":{"d1_databases":{"DB":{"id":"a"*8+"-aaaa-aaaa-aaaa-"+"a"*12},"PAYFAST_SANDBOX_DB":{"id":"sandbox"}},"env_vars":{}},"preview":{"d1_databases":{"DB":{"id":"preview"}}}}}
class AuditTests(unittest.TestCase):
    def test_exact_schema_and_missing(self):
        want=expected()
        self.assertEqual(len(want),8)
        self.assertEqual(compare([])["missing"],sorted(want))
        rows=[{"name":k,"type":v[0],"sql":v[1]} for k,v in want.items()]
        self.assertEqual(compare(rows)["exact"],8)
        rows[0]["sql"]+=" unexpected"
        self.assertEqual(len(compare(rows)["mismatched"]),1)
    def test_isolation_and_exact_commit(self):
        p=project()
        self.assertTrue(inspect(p,SHA)[0])
        with self.assertRaises(Blocked):inspect(p,'b'*40)
        p["deployment_configs"]["preview"]["d1_databases"]["DB"]=p["deployment_configs"]["production"]["d1_databases"]["DB"]
        with self.assertRaises(Blocked):inspect(p,SHA)
    def test_each_enabled_or_opaque_release_flag_blocks(self):
        for key in FLAGS:
            for value in ({"type":"plain_text","value":"true"},{"type":"secret_text"}):
                p=project();p["deployment_configs"]["production"]["env_vars"][key]=value
                with self.assertRaises(Blocked):inspect(p,SHA)
    def test_report_contains_no_address_or_credential_values(self):
        p=project();p["deployment_configs"]["production"]["env_vars"]={"FOUNDER_ALERT_TO":{"type":"plain_text","value":"private@example.test"},"RESEND_API_KEY":{"type":"secret_text","value":"secret_fixture"}}
        _,report=inspect(p,SHA)
        self.assertTrue(report["configuration_present"]["FOUNDER_ALERT_TO"])
        self.assertNotIn("private@example.test",str(report));self.assertNotIn("secret_fixture",str(report))
if __name__=="__main__":unittest.main()
