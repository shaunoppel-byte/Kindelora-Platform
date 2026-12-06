import unittest
from copy import deepcopy
from plus_trial_sandbox_configure import plan_patch,check_config,unrelated_config,ON,OFF,VAULT,TRIAL_FLAGS,deployment_ok,public_regression,Blocked

class SandboxConfigTests(unittest.TestCase):
    def config(self):
        env={k:{"type":"secret_text"} for k in ("PAYFAST_SANDBOX_MERCHANT_ID","PAYFAST_SANDBOX_MERCHANT_KEY","PAYFAST_SANDBOX_PASSPHRASE","PAYFAST_SANDBOX_ALLOWED_CIDRS","MEMBER_AUTH_PEPPER","FINANCE_OWNER_MEMBER_ID","RESEND_API_KEY","REGISTRATION_FROM_EMAIL")}
        env.update({"MEMBER_AUTH_ENABLED":ON,"PAYFAST_SANDBOX_ISOLATED_DB_ENABLED":ON,"PAYFAST_LIVE_CHECKOUT_ENABLED":ON,"KINDELORA_WELLBEING_RELEASE_APPROVED":ON})
        return {"production":{"env_vars":env,"d1_databases":{"DB":{"id":"primary"},"PAYFAST_SANDBOX_DB":{"id":"sandbox"}}},"preview":{"env_vars":{"OTHER":OFF}}}
    def test_only_new_trial_keys_and_existing_values_preserved(self):
        before=self.config()
        change=plan_patch(before,lambda n:"ab"*n)
        self.assertEqual(set(change),set(TRIAL_FLAGS)|{VAULT})
        self.assertEqual(change[VAULT],{"type":"secret_text","value":"ab"*32})
        after=deepcopy(before)
        after["production"]["env_vars"].update({**change,VAULT:{"type":"secret_text"}})
        check_config(before,after,True)
        self.assertEqual(unrelated_config(before),unrelated_config(after))
        for key in ("PAYFAST_LIVE_CHECKOUT_ENABLED","KINDELORA_WELLBEING_RELEASE_APPROVED","MEMBER_AUTH_ENABLED"):
            bad=deepcopy(after);bad["production"]["env_vars"][key]=OFF
            with self.assertRaises(Blocked):check_config(before,bad,True)
    def test_existing_vault_not_rotated_and_idempotent(self):
        before=self.config();env=before["production"]["env_vars"]
        env[VAULT]={"type":"secret_text"}
        for k in TRIAL_FLAGS:env[k]=ON
        self.assertEqual(plan_patch(before,lambda _:self.fail("never rotate")), {})
        bad=deepcopy(before);bad["production"]["env_vars"][VAULT]={"type":"plain_text","value":"not-allowed"}
        with self.assertRaises(Blocked):plan_patch(bad)
    def test_missing_prerequisite_or_unknown_flag_blocks(self):
        for key in ("MEMBER_AUTH_ENABLED","PAYFAST_SANDBOX_ISOLATED_DB_ENABLED","RESEND_API_KEY"):
            c=self.config();del c["production"]["env_vars"][key]
            with self.assertRaises(Blocked):plan_patch(c)
        c=self.config();c["production"]["env_vars"][TRIAL_FLAGS[0]]={"type":"plain_text","value":"unknown"}
        with self.assertRaises(Blocked):plan_patch(c)
    def test_restore_flags_but_retain_encrypted_vault(self):
        before=self.config();before["production"]["env_vars"][TRIAL_FLAGS[0]]=OFF
        after=deepcopy(before);after["production"]["env_vars"][VAULT]={"type":"secret_text"}
        check_config(before,after,False)
        after["production"]["env_vars"][TRIAL_FLAGS[0]]=ON
        with self.assertRaises(Blocked):check_config(before,after,False)
    def test_exact_main_deployment_boundary(self):
        sha="a"*40
        d={"id":"12345678-1234-1234-1234-123456789abc","environment":"production","deployment_trigger":{"metadata":{"branch":"main","commit_hash":sha}},"latest_stage":{"name":"deploy","status":"success"}}
        self.assertTrue(deployment_ok(d,sha))
        self.assertFalse(deployment_ok(d,"b"*40))
        d["environment"]="preview"
        self.assertFalse(deployment_ok(d,sha))
    def test_public_regression_uses_existing_routes_and_never_mutates(self):
        calls=[]
        bodies={"/api/member/registration-config":{"available":True},"/api/member/login-readiness":{"available":True},"/api/plus/status":{"checkoutAvailable":True},"/api/member/trial-sandbox":{"ok":False}}
        def get(path,status):
            calls.append((path,status))
            return bodies[path]
        self.assertEqual(public_regression(get),{"checkoutAvailable":True})
        self.assertEqual(calls,[("/api/member/registration-config",200),("/api/member/login-readiness",200),("/api/plus/status",200),("/api/member/trial-sandbox",404)])
        self.assertFalse(any("registration-readiness" in path for path,_ in calls))
    def test_public_regression_still_blocks_registration_failure(self):
        with self.assertRaisesRegex(Blocked,"registration configuration readiness regression"):
            public_regression(lambda path,status:{"available":False})
    def test_public_regression_rejects_anonymous_trial_access(self):
        bodies={"/api/member/registration-config":{"available":True},"/api/member/login-readiness":{"available":True},"/api/plus/status":{"checkoutAvailable":True},"/api/member/trial-sandbox":{"ok":True}}
        with self.assertRaisesRegex(Blocked,"anonymous sandbox access"):
            public_regression(lambda path,status:bodies[path])
if __name__=="__main__":unittest.main()
