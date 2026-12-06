"""Deploy recovery infrastructure only; no customer trial offer, access or billing."""
import copy,json,os,re,secrets,sys,time,urllib.request,urllib.error
from plus_trial_release_preflight import api,binding,require,Blocked,NoRedirect,PROJECT
from plus_trial_production_readonly import FLAGS,compare
from plus_trial_production_prepare import query
from plus_trial_production_config_prepare import sandbox_evidence,IDENTITY,VAULT
from plus_trial_sandbox_configure import ON,OFF,UUID,deployment_ok,public_json,public_regression
RUNNER="PAYFAST_TRIAL_LIVE_PERIODIC_RUNNER_ENABLED"
STAGE=(RUNNER,"PAYFAST_TRIAL_LIVE_ITN_ENABLED","PAYFAST_TRIAL_LIVE_SCHEDULE_VERIFICATION_ENABLED","PAYFAST_TRIAL_LIVE_CANCELLATION_ENABLED","PAYFAST_TRIAL_LIVE_RECONCILIATION_ENABLED")
DORMANT=tuple(k for k in FLAGS if k not in STAGE and k!=IDENTITY)
PATH="/pages/projects/"+PROJECT
def plan(config):
    env=config["production"].get("env_vars") or {}
    require(env.get(IDENTITY)==ON and env.get(VAULT,{}).get("type")=="secret_text","production identity or vault missing")
    require(all(env.get(k) in (None,OFF) for k in DORMANT),"customer release or unverified attestation enabled")
    require(all(env.get(k) in (None,ON,OFF) for k in STAGE),"unexpected recovery flag")
    for k in ("MEMBER_AUTH_ENABLED","PAYFAST_LIVE_ITN_ENABLED","PAYFAST_LIVE_RENEWAL_ITN_ENABLED"):
        require(env.get(k)==ON,"existing commercial dependency disabled: "+k)
    return {k:ON for k in STAGE if env.get(k)!=ON}
def unrelated(config):
    c=copy.deepcopy(config)
    env=c["production"].setdefault("env_vars",{})
    for k in STAGE:env.pop(k,None)
    return c
def verify(before,after,active=True):
    require(unrelated(before)==unrelated(after),"unrelated configuration drift")
    old=before["production"].get("env_vars") or {}
    new=after["production"].get("env_vars") or {}
    require(all(new.get(k)==(ON if active else old.get(k)) for k in STAGE),"recovery flag readback differs")
    require(all(new.get(k) in (None,OFF) for k in DORMANT),"customer release unexpectedly enabled")
def main():
    require(os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform" and os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_EVENT_NAME")=="push","reviewed main push only")
    account=os.environ.get("CF_ACCOUNT");read=os.environ.get("CF_TOKEN");d1=os.environ.get("D1_TOKEN");pages=os.environ.get("PAGES_TOKEN");gh=os.environ.get("GH_TOKEN");sha=os.environ.get("GITHUB_SHA","")
    require(re.fullmatch(r"[a-f0-9]{40}",sha) and pages and gh,"scoped release credentials missing")
    opener=urllib.request.build_opener(NoRedirect())
    def edit(path,method,body=None,ct="application/json"):
        req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+path,method=method,data=json.dumps(body).encode() if isinstance(body,dict) else body,headers={"Authorization":"Bearer "+pages,"Content-Type":ct,"User-Agent":"KINDELORA-recovery-stage/1"})
        try:
            with opener.open(req,timeout=30) as resp:r=json.load(resp)
        except urllib.error.HTTPError as e:raise Blocked("Cloudflare edit HTTP "+str(e.code)) from None
        except Exception:raise Blocked("Cloudflare edit unconfirmed") from None
        require(r.get("success") is True,"Cloudflare edit rejected")
        return r["result"]
    def project():return api(account,read,PATH)
    def main_sha():
        req=urllib.request.Request("https://api.github.com/repos/shaunoppel-byte/Kindelora-Platform/branches/main",headers={"Authorization":"Bearer "+gh,"Accept":"application/vnd.github+json","User-Agent":"KINDELORA-recovery-stage/1"})
        try:
            with opener.open(req,timeout=20) as r:return json.load(r)["commit"]["sha"]
        except Exception:raise Blocked("current main verification unavailable") from None
    def patch(changes):
        if changes:edit(PATH,"PATCH",{"deployment_configs":{"production":{"env_vars":changes}}})
    def smoke():
        baseline=public_regression(public_json)
        require(public_json("/api/member/trial-live-checkout",200).get("trialAvailable") is False,"public trial gate unexpectedly open")
        return baseline
    require(main_sha()==sha,"main changed before release")
    for _ in range(36):
        p=project()
        if deployment_ok(p.get("canonical_deployment") or {},sha):break
        time.sleep(5)
    else:raise Blocked("exact canonical main deployment unavailable")
    before=p["deployment_configs"];prod=before["production"];preview=before.get("preview",{});original=p["canonical_deployment"]
    db=binding(prod,"DB")
    require(bool(re.fullmatch(UUID,db or "")) and db!=binding(prod,"PAYFAST_SANDBOX_DB") and db!=binding(preview,"DB"),"production D1 isolation unavailable")
    meta=api(account,d1,"/d1/database/"+db)
    require(meta.get("uuid",meta.get("id"))==db,"physical D1 identity mismatch")
    schema=compare(query(account,d1,db,"SELECT type,name,sql FROM sqlite_schema WHERE name LIKE 'plus_trial_%'")[0]["results"])
    require(not schema["missing"] and not schema["mismatched"],"trial schema mismatch")
    evidence=sandbox_evidence(account,d1,prod,preview)
    require(evidence["verified_zero_setup_references"]>=1 and evidence["provider_confirmed_cancellations"]>=1 and evidence["stored_encrypted_mandates"]>=1,"sandbox evidence incomplete")
    def empty():
        rows=query(account,d1,db,"SELECT (SELECT COUNT(*) FROM plus_trial_reservations)+(SELECT COUNT(*) FROM plus_trial_live_provider_evidence)+(SELECT COUNT(*) FROM plus_trial_verified_conversions) AS n")[0]["results"]
        require(len(rows)==1 and rows[0].get("n")==0,"existing live trial records require separate review")
    empty()
    changes=plan(before);baseline=smoke()
    require(main_sha()==sha and project()["deployment_configs"]==before and project()["canonical_deployment"]["id"]==original["id"],"concurrent change")
    attempted=False;creation=False;did=None
    try:
        if changes:
            attempted=True;patch(changes);verify(before,project()["deployment_configs"])
        require(main_sha()==sha,"main changed before redeploy")
        empty()
        # Even if config already staged, verify it in the current canonical build.
        if changes:
            boundary="kin-recovery-"+secrets.token_hex(12)
            form=("--"+boundary+"\r\nContent-Disposition: form-data; name=\"branch\"\r\n\r\nmain\r\n--"+boundary+"--\r\n").encode()
            creation=True
            dep=edit(PATH+"/deployments","POST",form,"multipart/form-data; boundary="+boundary)
            did=dep.get("id","")
            require(re.fullmatch(UUID,did) and did!=original["id"] and dep.get("environment")=="production","unexpected deployment")
            for _ in range(60):
                dep=api(account,read,PATH+"/deployments/"+did)
                require(dep.get("id")==did and dep.get("environment")=="production","deployment identity mismatch")
                stage=dep.get("latest_stage") or {}
                require(stage.get("status") not in ("failure","canceled","cancelled","skipped"),"recovery stage deployment failed")
                if deployment_ok(dep,sha):break
                require(not(stage.get("name")=="deploy" and stage.get("status")=="success"),"deployment commit mismatch")
                time.sleep(5)
            else:raise Blocked("recovery stage deployment timed out")
            for _ in range(18):
                if project().get("canonical_deployment",{}).get("id")==did:break
                time.sleep(5)
            else:raise Blocked("canonical deployment not confirmed")
        final=project();verify(before,final["deployment_configs"])
        require(deployment_ok(final["canonical_deployment"],sha) and main_sha()==sha and smoke()==baseline,"production regression")
        empty()
        print("PASS: recovery infrastructure staged; existing checkout unchanged; no customer trial or paid conversion enabled",flush=True)
    except BaseException:
        if attempted or creation:
            try:
                now=project()
                require(unrelated(now["deployment_configs"])==unrelated(before),"concurrent config drift")
                empty()
                old=before["production"].get("env_vars") or {}
                patch({k:old.get(k) for k in STAGE});verify(before,project()["deployment_configs"],False)
                require(not creation or (did and re.fullmatch(UUID,did)),"uncertain deployment creation")
                if did:
                    for _ in range(24):
                        dep=api(account,read,PATH+"/deployments/"+did)
                        stage=dep.get("latest_stage") or {}
                        if stage.get("status") in ("failure","canceled","cancelled","skipped") or (stage.get("name")=="deploy" and stage.get("status")=="success"):break
                        time.sleep(5)
                    else:raise Blocked("deployment still pending")
                canonical=project().get("canonical_deployment") or {}
                require(canonical.get("id") in (original["id"],did),"unrelated canonical deployment")
                if canonical.get("id")!=original["id"]:
                    edit(PATH+"/deployments/"+original["id"]+"/rollback","POST")
                    for _ in range(18):
                        if project().get("canonical_deployment",{}).get("id")==original["id"]:break
                        time.sleep(5)
                    else:raise Blocked("rollback not confirmed")
                require(smoke()==baseline,"rollback readiness mismatch")
                print("PASS: prior flags and deployment restored",flush=True)
            except Exception:raise Blocked("recovery stage rollback requires operator review; do not retry blindly") from None
        raise
if __name__=="__main__":
    try:main()
    except Blocked as e:sys.exit("BLOCKED: "+str(e))
    except Exception:sys.exit("BLOCKED: recovery stage incomplete; audit before retry")
