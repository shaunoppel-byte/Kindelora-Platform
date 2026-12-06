import unittest
from copy import deepcopy
from plus_trial_production_config_prepare import plan,verify,guard_sql,VAULT,IDENTITY,GUARD,ON,OFF,FLAGS,Blocked
from plus_trial_production_readonly import expected
class ProductionPreparationTests(unittest.TestCase):
    def config(self):
        env={k:{"type":"secret_text"} for k in ("PAYFAST_LIVE_MERCHANT_ID","PAYFAST_LIVE_MERCHANT_KEY","PAYFAST_LIVE_PASSPHRASE","PAYFAST_LIVE_ALLOWED_CIDRS","MEMBER_AUTH_PEPPER","RESEND_API_KEY","REGISTRATION_FROM_EMAIL")}
        env.update({"MEMBER_AUTH_ENABLED":ON,"PAYFAST_LIVE_CHECKOUT_ENABLED":ON,"PAYFAST_TRIAL_SANDBOX_HOSTED_ENABLED":ON})
        return {"production":{"env_vars":env},"preview":{"env_vars":{"OTHER":OFF}}}
    def test_only_identity_and_vault_are_prepared(self):
        b=self.config();p=plan(b,lambda n:"ab"*n)
        self.assertEqual(set(p),{IDENTITY,VAULT})
        self.assertEqual(p[VAULT],{"type":"secret_text","value":"ab"*32})
        a=deepcopy(b);a["production"]["env_vars"].update({IDENTITY:ON,VAULT:{"type":"secret_text"}})
        verify(b,a)
        self.assertEqual(plan(a,lambda n:self.fail("must not rotate")),{})
        for k in FLAGS:
            if k==IDENTITY:continue
            bad=deepcopy(a);bad["production"]["env_vars"][k]=ON
            with self.assertRaises(Blocked):plan(bad)
            with self.assertRaises(Blocked):verify(b,bad)
    def test_existing_registration_and_payment_configuration_unchanged(self):
        b=self.config();a=deepcopy(b);a["production"]["env_vars"].update({IDENTITY:ON,VAULT:{"type":"secret_text"}})
        for k in ("MEMBER_AUTH_ENABLED","PAYFAST_LIVE_CHECKOUT_ENABLED","PAYFAST_TRIAL_SANDBOX_HOSTED_ENABLED"):
            bad=deepcopy(a);bad["production"]["env_vars"][k]=OFF
            with self.assertRaises(Blocked):verify(b,bad)
    def test_guard_exact_and_single_object(self):
        ddl=guard_sql()
        self.assertTrue(ddl.startswith("CREATE TRIGGER IF NOT EXISTS "+GUARD))
        self.assertEqual(ddl.count("CREATE TRIGGER"),1)
        self.assertIn(GUARD,expected())
    def test_reject_plaintext_vault(self):
        b=self.config();b["production"]["env_vars"][VAULT]={"type":"plain_text","value":"unsafe"}
        with self.assertRaises(Blocked):plan(b)
if __name__=="__main__":unittest.main()
