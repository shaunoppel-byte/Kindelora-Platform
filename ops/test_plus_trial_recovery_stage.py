import unittest
from copy import deepcopy
from plus_trial_recovery_stage import STAGE,DORMANT,plan,verify,ON,OFF,IDENTITY,VAULT,Blocked
class StageTests(unittest.TestCase):
    def config(self):
        return {"production":{"env_vars":{IDENTITY:ON,VAULT:{"type":"secret_text"},"MEMBER_AUTH_ENABLED":ON,"PAYFAST_LIVE_ITN_ENABLED":ON,"PAYFAST_LIVE_RENEWAL_ITN_ENABLED":ON,"PAYFAST_LIVE_CHECKOUT_ENABLED":ON}},"preview":{"env_vars":{"OTHER":OFF}}}
    def test_only_stage_flags(self):
        before=self.config();changes=plan(before);self.assertEqual(set(changes),set(STAGE))
        after=deepcopy(before);after["production"]["env_vars"].update(changes)
        verify(before,after);self.assertEqual(plan(after),{})
        verify(before,before,False)
        for k in DORMANT:
            bad=deepcopy(after);bad["production"]["env_vars"][k]=ON
            with self.assertRaises(Blocked):plan(bad)
            with self.assertRaises(Blocked):verify(before,bad)
    def test_existing_configuration_preserved(self):
        before=self.config();after=deepcopy(before);after["production"]["env_vars"].update(plan(before))
        for k in ("MEMBER_AUTH_ENABLED","PAYFAST_LIVE_CHECKOUT_ENABLED","PAYFAST_LIVE_ITN_ENABLED",VAULT):
            bad=deepcopy(after);bad["production"]["env_vars"][k]=OFF
            with self.assertRaises(Blocked):verify(before,bad)
if __name__=="__main__":unittest.main()
