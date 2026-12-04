import unittest
from importlib import import_module
r=import_module("consolidated-production-release")
s=import_module("verify-production-staging-evidence")
import copy
class ReleaseTests(unittest.TestCase):
 def setUp(self):
  self.before={"production":{"env_vars":{"PAYFAST_LIVE_CHECKOUT_ENABLED":{"type":"plain_text","value":"false"},"MEMBER_AUTH_PEPPER":{"type":"secret_text","value":""}},"r2_buckets":{"WELLBEING_PRIVATE":{"name":"kindelora-wellbeing-production"}}},"preview":{"env_vars":{}}}
 def test_stage_only_does_not_require_member_sessions(self):
  self.assertEqual(r.release_mode({"RELEASE_MODE":"stage-only","CONFIRM":"APPROVED_SIX_PRODUCTION_STAGE_ONLY_FREE_HEADROOM_VERIFIED"}),"stage-only")
 def test_mode_confirmation_cannot_authorise_activation(self):
  with self.assertRaises(ValueError): r.release_mode({"RELEASE_MODE":"activate","CONFIRM":"APPROVED_SIX_PRODUCTION_STAGE_ONLY_FREE_HEADROOM_VERIFIED"})
  with self.assertRaises(ValueError): r.release_mode({"RELEASE_MODE":"stage-only","CONFIRM":"APPROVED_SIX_PRODUCTION_FREE_HEADROOM_VERIFIED"})
 def test_activation_requires_distinct_authorised_sessions(self):
  env={"RELEASE_MODE":"activate","CONFIRM":"APPROVED_SIX_PRODUCTION_FREE_HEADROOM_VERIFIED"}
  with self.assertRaises(ValueError): r.release_mode(env)
  env.update(QA_PROD_FREE_SESSION="a"*64,QA_PROD_PLUS_SESSION="a"*64)
  with self.assertRaises(ValueError): r.release_mode(env)
  env["QA_PROD_PLUS_SESSION"]="b"*64
  self.assertEqual(r.release_mode(env),"activate")
 def test_temporary_qa_requires_its_own_confirmation(self):
  env={"RELEASE_MODE":"activate-temporary-qa","CONFIRM":"APPROVED_TEMPORARY_QA_PRODUCTION_FREE_HEADROOM_VERIFIED"}
  self.assertEqual(r.release_mode(env),"activate-temporary-qa")
  env["CONFIRM"]="APPROVED_SIX_PRODUCTION_FREE_HEADROOM_VERIFIED"
  with self.assertRaises(ValueError): r.release_mode(env)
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
 def fake_fetch(self,status="completed",conclusion="success",changed=False,ancestor=True):
  run=47290205276; sha="a"*40; release="b"*40
  known={i:(h,p,ok) for i,h,p,ok in s.RUNS}
  known[run]=(sha,"wellbeing-installed-pwa.yml",True)
  step_names={47279904893:("Recover exact six private masters","Build and verify accepted package","Transfer to Preview only"),47281713288:("Verify private approved package and retire exact test snapshot",),run:("Reconcile prior installed Preview deployment","Prove genuine PWA installation on disabled Preview before any cloud writes","Verify genuine installed standalone desktop app with approved Preview content","Remove isolated QA Chrome policy if interrupted","Remove transient local private files")}
  def fetch(path):
   if path.startswith("/compare/"):
    return {"status":"ahead" if ancestor else "diverged","merge_base_commit":{"sha":sha if ancestor else "c"*40}}
   if path.startswith("/contents/functions/api/member?"):
    entries=[{"name":n,"type":"file","sha":pin if path.endswith(release) else "old"} for n,pin in {**s.QA_MEMBER_DELTA,**s.FINANCE_MEMBER_DELTA}.items()]
    return entries+[{"name":"entitlement.js","type":"file","sha":"changed" if changed and path.endswith(release) else "same"}]
   if path.startswith("/contents/functions/_lib/wellbeing-production-qa-session.js?"):
    return {"sha":s.QA_HELPER_SHA}
   if path.startswith("/contents/"):
    return {"sha":"changed" if changed and path.endswith(release) else "same"}
   i=int(path.split("/")[3])
   h,p,ok=known[i]
   if "/jobs?" in path:
    return {"total_count":1,"jobs":[{"steps":[{"name":n,"conclusion":"success"} for n in step_names[i]]}]}
   return {"id":i,"head_branch":"main","head_sha":h,"event":"push","path":".github/workflows/"+p,"status":status if i==run else "completed","conclusion":conclusion if i==run else ("success" if ok else "failure")}
  return fetch
 def test_exact_replacement_staging_acceptance(self):
  s.verify(self.fake_fetch(),47290205276,"b"*40)
 def test_staging_pending_or_failure_blocks(self):
  for status,conclusion in [("in_progress",None),("completed","failure")]:
   with self.assertRaises(ValueError): s.verify(self.fake_fetch(status,conclusion),47290205276,"b"*40)
 def test_staging_code_change_or_unrelated_branch_blocks(self):
  for fake in (self.fake_fetch(changed=True),self.fake_fetch(ancestor=False)):
   with self.assertRaises(ValueError): s.verify(fake,47290205276,"b"*40)
 def test_unreviewed_finance_delta_blocks_release(self):
  original=self.fake_fetch()
  def fetch(path):
   result=original(path)
   if path.startswith("/contents/functions/api/member?") and path.endswith("b"*40):
    for entry in result:
     if entry["name"]=="executive-traffic.js": entry["sha"]="unreviewed"
   return result
  with self.assertRaises(ValueError): s.verify(fetch,47290205276,"b"*40)
 def test_prior_failed_run_cannot_be_reused(self):
  with self.assertRaises(ValueError): s.verify(self.fake_fetch(),47290205275,"b"*40)
if __name__=="__main__": unittest.main()
