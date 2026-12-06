"""Consolidated sandbox-only configuration, never customer trial activation.
Run only from protected reviewed main after exact isolated schema provisioning.
Uses the established Pages partial env-var PATCH and deployment mechanism."""
import copy
import json
import os
import re
import secrets
import sys
import time
import urllib.request
import urllib.error
from plus_trial_release_preflight import (
    NoRedirect, Blocked, require, inspect_project, staging_audit, STAGING_ID, TRIAL_FLAGS, LIVE_FLAGS,
)
PATH="/pages/projects/kindelora"
ORIGIN="https://kindelora.pages.dev"
VAULT="PAYFAST_TRIAL_SANDBOX_VAULT_KEY"
KEYS=set(TRIAL_FLAGS)|{VAULT}
ON={"type":"plain_text","value":"true"}
OFF={"type":"plain_text","value":"false"}
UUID=r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"
CONFIRM="APPROVED_OWNER_TRIAL_SANDBOX_ONLY_BACKUP_AND_FREE_CAPACITY_VERIFIED"

def unrelated_config(config):
    c=copy.deepcopy(config)
    env=c["production"].setdefault("env_vars",{})
    for k in KEYS:env.pop(k,None)
    return c

def plan_patch(config,secret_factory=secrets.token_hex):
    env=config["production"].get("env_vars") or {}
    require(all(env.get(k) in (None,ON,OFF) for k in TRIAL_FLAGS),"unexpected trial flag configuration")
    require(env.get("PAYFAST_SANDBOX_ISOLATED_DB_ENABLED")==ON,"existing isolated sandbox not enabled")
    require(env.get("MEMBER_AUTH_ENABLED")==ON,"member authentication not enabled")
    for k in ("PAYFAST_SANDBOX_MERCHANT_ID","PAYFAST_SANDBOX_MERCHANT_KEY","PAYFAST_SANDBOX_PASSPHRASE","PAYFAST_SANDBOX_ALLOWED_CIDRS","MEMBER_AUTH_PEPPER","FINANCE_OWNER_MEMBER_ID","RESEND_API_KEY","REGISTRATION_FROM_EMAIL"):
        require(k in env,"existing required configuration missing: "+k)
    key=env.get(VAULT)
    require(key is None or key.get("type")=="secret_text","existing vault must be encrypted secret")
    changes={k:ON for k in TRIAL_FLAGS if env.get(k)!=ON}
    if key is None:
        # Never rotate an existing token vault key. Never log the generated key.
        changes[VAULT]={"type":"secret_text","value":secret_factory(32)}
    return changes

def check_config(before,after,active):
    require(unrelated_config(before)==unrelated_config(after),"configuration drift outside sandbox trial keys")
    old=before["production"].get("env_vars") or {}
    new=after["production"].get("env_vars") or {}
    require(all(new.get(k)==ON for k in TRIAL_FLAGS) if active else all(new.get(k)==old.get(k) for k in TRIAL_FLAGS),"trial flags differ from expected state")
    if old.get(VAULT) is not None:
        require(new.get(VAULT)==old[VAULT],"existing vault secret changed")
    elif active:
        require(new.get(VAULT,{}).get("type")=="secret_text","new encrypted vault secret unavailable")
    else:
        require(new.get(VAULT) is None or new.get(VAULT,{}).get("type")=="secret_text","unexpected vault recovery state")

def deployment_ok(dep,sha=None):
    meta=(dep.get("deployment_trigger") or {}).get("metadata") or {}
    stage=dep.get("latest_stage") or {}
    return dep.get("environment")=="production" and bool(re.fullmatch(UUID,dep.get("id",""))) and meta.get("branch")=="main" and (sha is None or meta.get("commit_hash")==sha) and stage.get("name")=="deploy" and stage.get("status")=="success"

def public_regression(get):
    # Reuse the established public readiness contract, not an invented path.
    require(get("/api/member/registration-config",200).get("available") is True,"registration configuration readiness regression")
    require(get("/api/member/login-readiness",200).get("available") is True,"login readiness regression")
    commercial=get("/api/plus/status",200)
    require(type(commercial.get("checkoutAvailable")) is bool,"commercial readiness unavailable")
    require(get("/api/member/trial-sandbox",404).get("ok") is False,"anonymous sandbox access unexpectedly available")
    return commercial

def public_json(path,status):
    opener=urllib.request.build_opener(NoRedirect())
    r=urllib.request.Request(ORIGIN+path,headers={"Accept":"application/json","User-Agent":"KINDELORA-QA/1.0 (+https://kindelora.pages.dev)","Cache-Control":"no-cache"})
    def decode(resp):
        require("application/json" in (resp.headers.get("Content-Type") or "").lower(),"public readiness returned non-JSON: "+path)
        try:d=json.load(resp)
        except (ValueError,TypeError):raise Blocked("invalid public readiness JSON: "+path) from None
        require(isinstance(d,dict),"invalid public readiness response: "+path)
        return d
    try:
        with opener.open(r,timeout=30) as resp:
            require(resp.status==status,"unexpected public readiness status: "+path+" HTTP "+str(resp.status))
            return decode(resp)
    except urllib.error.HTTPError as e:
        require(e.code==status,"unexpected public readiness status: "+path+" HTTP "+str(e.code))
        return decode(e)
    except urllib.error.URLError:raise Blocked("public readiness network failure: "+path) from None

def main():
    require(os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform" and os.environ.get("GITHUB_REF")=="refs/heads/main","protected reviewed main only")
    require(os.environ.get("CONFIRM")==CONFIRM,"explicit owner sandbox-only release and verified capacity/backup confirmation required")
    sha=os.environ.get("GITHUB_SHA","")
    account=os.environ.get("CF_ACCOUNT","")
    pages=os.environ.get("PAGES_TOKEN","")
    resources=os.environ.get("STAGING_TOKEN","")
    gh=os.environ.get("GH_TOKEN","")
    require(re.fullmatch(r"[a-f0-9]{40}",sha) and re.fullmatch(r"[a-fA-F0-9]{32}",account) and pages and resources and gh,"existing scoped credentials missing")
    opener=urllib.request.build_opener(NoRedirect())
    def api(path,method="GET",body=None,content_type="application/json"):
        if isinstance(body,dict):body=json.dumps(body).encode()
        request=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+path,method=method,data=body,headers={"Authorization":"Bearer "+pages,"Content-Type":content_type,"User-Agent":"KINDELORA-trial-QA/1"})
        try:
            with opener.open(request,timeout=30) as resp:d=json.load(resp)
        except urllib.error.HTTPError as e:raise Blocked("Cloudflare HTTP "+str(e.code)) from None
        except Exception:raise Blocked("Cloudflare request unconfirmed") from None
        require(d.get("success") is True,"Cloudflare request unconfirmed")
        return d["result"]
    def project():return api(PATH)
    def current_main():
        r=urllib.request.Request("https://api.github.com/repos/shaunoppel-byte/Kindelora-Platform/branches/main",headers={"Authorization":"Bearer "+gh,"Accept":"application/vnd.github+json","User-Agent":"KINDELORA-trial-QA/1"})
        try:
            with opener.open(r,timeout=20) as resp:return json.load(resp)["commit"]["sha"]
        except urllib.error.HTTPError as e:raise Blocked("GitHub main verification HTTP "+str(e.code)) from None
        except Exception:raise Blocked("GitHub main verification unavailable") from None
    def patch_flags(changes):
        if changes:api(PATH,"PATCH",{"deployment_configs":{"production":{"env_vars":changes}}})
    print("Stage: verify current main and canonical deployment",flush=True)
    require(current_main()==sha,"main changed before release")
    p=project();before=p["deployment_configs"];original=p.get("canonical_deployment") or {}
    report=inspect_project(p)
    require(report["sandbox_binding_matches_reviewed_staging"] and deployment_ok(original,sha),"exact canonical reviewed main and physical sandbox isolation required")
    print("Stage: verify isolated schema",flush=True)
    audit=staging_audit(account,resources)
    require(not audit["missing"] and not audit["mismatched"],"isolated trial schema not provisioned exactly")
    changes=plan_patch(before)
    def smoke():return public_regression(public_json)
    print("Stage: established public readiness checks before configuration",flush=True)
    baseline=smoke()
    require(current_main()==sha and project()["deployment_configs"]==before and project()["canonical_deployment"]["id"]==original["id"],"configuration or deployment changed")
    print("PASS: baseline read-only readiness and exact configuration verified",flush=True)
    attempted=False
    creation_attempted=False
    did=None
    try:
        if changes:
            attempted=True
            print("Stage: apply sandbox-only configuration",flush=True)
            patch_flags(changes)
            check_config(before,project()["deployment_configs"],True)
        require(current_main()==sha,"main changed before redeploy")
        # A fresh main build is needed even on an idempotent retry to prove
        # the current config was incorporated. Do not retry ambiguous POST.
        boundary="kin-trial-"+secrets.token_hex(12)
        form=("--"+boundary+"\r\nContent-Disposition: form-data; name=\"branch\"\r\n\r\nmain\r\n--"+boundary+"--\r\n").encode()
        creation_attempted=True
        print("Stage: request exact main deployment",flush=True)
        dep=api(PATH+"/deployments","POST",form,"multipart/form-data; boundary="+boundary)
        did=dep.get("id","")
        require(bool(re.fullmatch(UUID,did)) and dep.get("environment")=="production" and did!=original["id"],"unexpected deployment identity")
        for _ in range(120):
            dep=api(PATH+"/deployments/"+did)
            stage=dep.get("latest_stage") or {}
            require(dep.get("id")==did and dep.get("environment")=="production","unexpected deployment boundary")
            require(stage.get("status") not in ("failure","canceled","cancelled","skipped"),"sandbox config deployment failed")
            if deployment_ok(dep,sha):break
            require(not (stage.get("name")=="deploy" and stage.get("status")=="success"),"deployment commit mismatch")
            time.sleep(5)
        else:raise Blocked("sandbox configuration deployment timed out")
        for _ in range(18):
            now=project()
            if now.get("canonical_deployment",{}).get("id")==did:break
            time.sleep(5)
        else:raise Blocked("canonical deployment not verified")
        print("Stage: post-deployment public readiness and configuration verification",flush=True)
        check_config(before,now["deployment_configs"],True)
        require(current_main()==sha and smoke()==baseline,"existing commercial readiness changed")
        print("PASS: reviewed owner-only sandbox configuration deployed; current registration and immediate payment readiness preserved. Actual provider/email acceptance still required; customer trials NOT live.",flush=True)
    except BaseException:
        if attempted or creation_attempted:
            # Restore only our trial flags. Retain a newly generated encrypted
            # vault key so any captured sandbox token remains decryptable.
            # Refuse to overwrite concurrent edits or unrelated deployments.
            try:
                now=project()
                require(unrelated_config(now["deployment_configs"])==unrelated_config(before),"configuration drift; manual recovery required")
                old=before["production"].get("env_vars") or {}
                patch_flags({k:old.get(k) for k in TRIAL_FLAGS})
                check_config(before,project()["deployment_configs"],False)
                require(not creation_attempted or (did and re.fullmatch(UUID,did)),"uncertain deployment creation; manual reconciliation required")
                if did:
                    for _ in range(24):
                        dep=api(PATH+"/deployments/"+did);stage=dep.get("latest_stage") or {}
                        require(dep.get("id")==did and dep.get("environment")=="production","unexpected deployment identity")
                        if stage.get("status") in ("failure","canceled","cancelled","skipped") or (stage.get("name")=="deploy" and stage.get("status")=="success"):break
                        time.sleep(5)
                    else:raise Blocked("owned deployment still pending; manual recovery required")
                canonical=project().get("canonical_deployment") or {}
                require(canonical.get("id") in (original["id"],did),"unrelated canonical deployment; manual recovery required")
                if canonical.get("id")!=original["id"]:
                    require(deployment_ok(api(PATH+"/deployments/"+original["id"]),sha),"rollback target not verified")
                    api(PATH+"/deployments/"+original["id"]+"/rollback","POST")
                    for _ in range(18):
                        if project().get("canonical_deployment",{}).get("id")==original["id"]:break
                        time.sleep(5)
                    else:raise Blocked("canonical rollback not verified")
                require(smoke()==baseline,"post-rollback public readiness differs")
                print("PASS: previous trial flags and canonical deployment restored; encrypted vault retained for safe cleanup",flush=True)
            except Exception:
                raise Blocked("sandbox configuration recovery requires operator review; do not retry blindly") from None
        raise
if __name__=="__main__":
    try:
        if sys.argv[1:]==["public-audit"]:
            public_regression(public_json)
            print("PASS: established live public readiness and anonymous trial denial; read-only audit",flush=True)
        elif not sys.argv[1:]:main()
        else:raise Blocked("unknown operation")
    except Blocked as e:sys.exit("BLOCKED: "+str(e))
    except Exception:sys.exit("BLOCKED: sandbox configuration incomplete; verify deployment and flags before retry")
