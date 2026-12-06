import unittest
from plus_trial_release_preflight import STAGING_ID, inspect_project, compare_schema, expected_schema

class ReleasePreflightTests(unittest.TestCase):
    def project(self):
        return {"production_branch":"main","canonical_deployment":{"latest_stage":{"status":"success"},"deployment_trigger":{"metadata":{"branch":"main","commit_hash":"a"*40}}},"deployment_configs":{"production":{"d1_databases":{"DB":{"id":"primary"},"PAYFAST_SANDBOX_DB":{"id":STAGING_ID}},"env_vars":{"PAYFAST_TRIAL_SANDBOX_HOSTED_ENABLED":{"type":"plain_text","value":"false"},"PAYFAST_TRIAL_SANDBOX_VAULT_KEY":{"type":"secret_text","value":"never-log-this"},"PAYFAST_LIVE_CHECKOUT_ENABLED":{"type":"plain_text","value":"true"}}},"preview":{"d1_databases":{"DB":{"id":"preview"}}}}}
    def test_exact_isolated_binding(self):
        r=inspect_project(self.project())
        self.assertTrue(r["sandbox_binding_matches_reviewed_staging"])
        self.assertEqual(r["trial_flags"]["PAYFAST_TRIAL_SANDBOX_HOSTED_ENABLED"],"disabled")
        self.assertEqual(r["live_flags"]["PAYFAST_LIVE_CHECKOUT_ENABLED"],"enabled")
        self.assertNotIn("never-log-this",repr(r))
        self.assertNotIn(STAGING_ID,repr(r))
    def test_primary_preview_or_other_database_rejected(self):
        for target in ("primary","preview","other",None):
            p=self.project()
            p["deployment_configs"]["production"]["d1_databases"]["PAYFAST_SANDBOX_DB"]["id"]=target
            self.assertFalse(inspect_project(p)["sandbox_binding_matches_reviewed_staging"])
    def test_schema_exact_missing_and_mismatch(self):
        expected=expected_schema()
        self.assertGreater(len(expected),8)
        rows=[{"name":k,"type":v[0],"sql":v[1]} for k,v in expected.items()]
        r=compare_schema(rows)
        self.assertEqual(r["present_exact"],len(expected))
        self.assertEqual(r["missing"],[])
        self.assertEqual(r["mismatched"],[])
        removed=rows.pop()
        rows[0]["sql"]+=" extra"
        r=compare_schema(rows)
        self.assertIn(removed["name"],r["missing"])
        self.assertIn(rows[0]["name"],r["mismatched"])
    def test_missing_configuration_is_explicit(self):
        r=inspect_project({})
        self.assertFalse(r["production_main"])
        self.assertFalse(r["sandbox_binding_distinct"])
        self.assertEqual(r["trial_flags"]["PAYFAST_TRIAL_SANDBOX_HOSTED_ENABLED"],"missing")
if __name__=="__main__":unittest.main()
