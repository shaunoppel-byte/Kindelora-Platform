import unittest
from importlib import import_module
r=import_module("consolidated-production-release")
s=import_module("verify-production-staging-evidence")
import copy
class ReleaseTests(unittest.TestCase):
 def setUp(self):
  self.before={"production":{"env_vars":{"PAYFAST_LIVE_CHECKOUT_ENABLED":{"type":"plain_text","value":"false"},"MEMBER_AUTH_PEPPER":{"type":"secret_text","value":""}},"r2_buckets":{"WELLBEING_PRIVATE":{"name":"kindelora-wellbeing-production"}}},"preview":{"env_vars":{}}}
 def test_only_release_flag(self):
  active=copy.deepcopy(self.before)
  active["production"]["env_vars"][r.FLAG]={"type":"plain_text","value":"true"}
  r.check_change(self.before,active,True)
  self.assertRaises(ValueError,r.check_change,self.before,active,False)
  active["production"]["env_vars"]["PAYFAST_LIVE_CHECKOUT_ENABLED"]["value"]="true"
  self.assertRaises(ValueError,r.check_change,self.before,active,True)
 def test_rollback_allows_inactive_flag_only(self):
  inactive=copy.deepcopy(self.before)
  inactive["production"]["env_vars"][r.FLAG]={"type":"plain_text","value":"false"}
  r.check_change(self.before,inactive,False)
  inactive["preview"]["env_vars"]["other"]={"type":"plain_text","value":"true"}
  self.assertRaises(ValueError,r.check_change,self.before,inactive,False)
 def test_wrong_deployment_fails(self):
  dep={"id":"00000000-0000-0000-0000-000000000001","environment":"production","deployment_trigger":{"metadata":{"branch":"main","commit_hash":"a"*40}},"latest_stage":{"name":"deploy","status":"success"}}
  self.assertTrue(r.deployment_ok(dep,"a"*40))
  self.assertFalse(r.deployment_ok(dep,"b"*40))
  dep["environment"]="preview"
  self.assertFalse(r.deployment_ok(dep))
 def test_staging_pending_or_failure_blocks(self):
  for status,conclusion in [("in_progress",None),("completed","failure")]:
   with self.assertRaises(ValueError): s.verify(lambda path:{"id":s.RUNS[0][0],"head_branch":"main","head_sha":"bad","status":status,"conclusion":conclusion})
if __name__=="__main__": unittest.main()
