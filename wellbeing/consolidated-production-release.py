"""Consolidated release: exact private transfer, single flag activation, read-only QA, guarded rollback."""
import copy,json,os,re,secrets,subprocess,sys,time,urllib.request,urllib.error
from importlib import import_module
from pathlib import Path
guard=import_module("upload-approved-six")
FLAG="KINDELORA_WELLBEING_RELEASE_APPROVED"
PROJECT="/pages/projects/kindelora"
UUID=r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"
def require(ok,msg):
    if not ok: raise ValueError(msg)
def without_flag(config):
    cfg=copy.deepcopy(config)
    cfg["production"].setdefault("env_vars",{}).pop(FLAG,None)
    return cfg
def check_change(before,after,active):
    require(without_flag(before)==without_flag(after),"Configuration drift outside release flag")
    flag=(after["production"].get("env_vars") or {}).get(FLAG)
    require(flag=={"type":"plain_text","value":"true"} if active else flag is None or flag=={"type":"plain_text","value":"false"},"Unexpected production release flag")
def deployment_ok(dep,sha=None):
    trigger=dep.get("deployment_trigger",{}).get("metadata",{})
    stage=dep.get("latest_stage") or {}
    return (dep.get("environment")=="production" and bool(re.fullmatch(UUID,dep.get("id",""))) and trigger.get("branch")=="main" and (sha is None or trigger.get("commit_hash")==sha) and stage.get("name")=="deploy" and stage.get("status")=="success")
def release_mode(env):
    mode=env.get("RELEASE_MODE","")
    confirmations={"stage-only":"APPROVED_SIX_PRODUCTION_STAGE_ONLY_FREE_HEADROOM_VERIFIED","activate":"APPROVED_SIX_PRODUCTION_FREE_HEADROOM_VERIFIED","activate-temporary-qa":"APPROVED_TEMPORARY_QA_PRODUCTION_FREE_HEADROOM_VERIFIED"}
    require(mode in confirmations and env.get("CONFIRM")==confirmations.get(mode),"Explicit mode-specific production confirmation missing")
    if mode=="activate":
        for key in ("QA_PROD_FREE_SESSION","QA_PROD_PLUS_SESSION"):
            require(re.fullmatch(r"[a-f0-9]{64}",env.get(key,"")),"Protected authorised QA session missing")
        require(env["QA_PROD_FREE_SESSION"]!=env["QA_PROD_PLUS_SESSION"],"Distinct QA identities required")
    return mode
def main():
    mode=release_mode(os.environ)
    require(os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform" and os.environ.get("GITHUB_REF")=="refs/heads/main","Unexpected release branch")
    sha=os.environ.get("GITHUB_SHA","")
    require(re.fullmatch(r"[a-f0-9]{40}",sha),"Expected main commit unavailable")
    account=os.environ.get("CF_ACCOUNT","");pages=os.environ.get("PAGES_TOKEN","");resources=os.environ.get("RESOURCE_TOKEN","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and pages and resources,"Existing Cloudflare credentials unavailable")
    base="https://api.cloudflare.com/client/v4/accounts/"+account
    opener=urllib.request.build_opener(guard.NoRedirect())
    def api(path,method="GET",data=None,ctype="application/json"):
        if isinstance(data,dict): data=json.dumps(data).encode()
        req=urllib.request.Request(base+path,data=data,method=method,headers={"Authorization":"Bearer "+pages,"Content-Type":ctype,"User-Agent":"KINDELORA-QA/1.0"})
        with opener.open(req,timeout=30) as r: payload=json.load(r)
        require(payload.get("success") is True,"Cloudflare API request failed")
        return payload["result"]
    def project(): return api(PROJECT)
    def qa(phase):
        # Never pass credentials on the command line. Strip Cloudflare/GitHub credentials.
        child={k:v for k,v in os.environ.items() if k not in ("PAGES_TOKEN","RESOURCE_TOKEN","CF_ACCOUNT","GH_TOKEN","GITHUB_TOKEN","R2_ACCESS_KEY_ID","R2_SECRET_ACCESS_KEY")}
        subprocess.run(["node","wellbeing/production-release-qa.mjs",phase],env=child,check=True,timeout=180)
    def set_flag(value):
        api(PROJECT,"PATCH",{"deployment_configs":{"production":{"env_vars":{FLAG:value}}}})
    def current_main():
        token=os.environ.get("GH_TOKEN","");require(token,"GitHub read token missing")
        req=urllib.request.Request("https://api.github.com/repos/shaunoppel-byte/Kindelora-Platform/branches/main",headers={"Authorization":"Bearer "+token,"User-Agent":"KINDELORA-QA/1.0","Accept":"application/vnd.github+json"})
        with urllib.request.urlopen(req,timeout=20) as r: return json.load(r)["commit"]["sha"]
    require(current_main()==sha,"Main changed after workflow start")
    before=guard.check_config(account,pages,resources)
    p=project()
    require(p.get("production_branch")=="main" and p["deployment_configs"]==before,"Unexpected project configuration")
    original=p.get("canonical_deployment") or {}
    require(deployment_ok(original),"Previous healthy production deployment unavailable")
    if mode=="activate-temporary-qa":
        # GitHub merge and Pages deployment are asynchronous; do not seed
        # until the exact reviewed QA-capable code is canonical and disabled.
        for _ in range(60):
            p=project()
            require(p["deployment_configs"]==before and current_main()==sha,"Production config or main changed during disabled deployment wait")
            original=p.get("canonical_deployment") or {}
            if deployment_ok(original,sha): break
            time.sleep(5)
        else: raise ValueError("Exact reviewed disabled main deployment not canonical; no fixture created")
    old_id=original["id"]
    old_flag=(before["production"].get("env_vars") or {}).get(FLAG)
    # Strictly preserve existing authentication and payment configuration, including all
    # secret placeholders; do not reconstruct or resend the full env_vars map.
    subprocess.run(["python3","wellbeing/verify-production-staging-evidence.py"],check=True,timeout=90)
    # Capture the expected commercial readiness from the unchanged existing flags.
    if mode=="activate-temporary-qa":
        os.environ["QA_EXPECTED_CHECKOUT_AVAILABLE"]="true" if import_module("temporary-production-qa").commercial_status(before) else "false"
    qa("preflight" if mode=="activate" else "public-disabled")
    root=Path(os.environ["RUNNER_TEMP"])/"wellbeing-approved-package"
    access,secret=import_module("check-existing-r2-s3").derive(account,resources)
    # Transfer only the exact accepted package. Preview bytes and metadata must
    # match the full locally reconstructed package before any production write.
    import boto3
    from botocore.config import Config
    client=boto3.client("s3",endpoint_url="https://"+account+".r2.cloudflarestorage.com",region_name="auto",aws_access_key_id=access,aws_secret_access_key=secret,config=Config(signature_version="s3v4",s3={"addressing_style":"path"},connect_timeout=15,read_timeout=45,retries={"total_max_attempts":2},request_checksum_calculation="when_required",response_checksum_validation="when_required"))
    items=guard.load_items(root)
    def inventory(bucket,exact):
        listing=client.list_objects_v2(Bucket=bucket,Prefix="approved/",MaxKeys=100)
        keys={x["Key"] for x in listing.get("Contents",[])}
        expected={x[0] for x in items}
        require(not listing.get("IsTruncated") and (keys==expected if exact else keys<=expected),"Unexpected approved storage inventory")
        if exact:
            for item in items: guard.verify_object(client,bucket,item)
    inventory(guard.BUCKETS["preview"],True)
    if mode=="stage-only":
        inventory(guard.BUCKETS["production"],False)
        require(guard.check_config(account,pages,resources)==before and current_main()==sha,"Configuration or main changed before transfer")
        guard.upload(client,guard.BUCKETS["production"],items)
    # Both activation modes require the already-staged complete exact package.
    # No repeated media uploads on activation.
    inventory(guard.BUCKETS["production"],True)
    require(guard.check_config(account,pages,resources)==before,"Configuration changed during private transfer")
    print("PASS: exact 13-object private production inventory, metadata and byte readback; release still inactive",flush=True)
    require(current_main()==sha and (project().get("canonical_deployment") or {}).get("id")==old_id,"Main or canonical deployment changed before activation")
    if mode=="stage-only":
        qa("public-disabled")
        require(guard.check_config(account,pages,resources)==before and (project().get("canonical_deployment") or {}).get("id")==old_id,"Stage-only configuration or deployment drift")
        print("PASS: private production package staged; activation explicitly skipped; customer-facing release remains disabled",flush=True)
        return
    # Temporary fixtures are explicitly authorised and isolated to this run.
    fixture=None
    attempted=False
    creation_attempted=False
    did=None
    try:
        if mode=="activate-temporary-qa":
            require(guard.check_config(account,pages,resources)==before and current_main()==sha and (project().get("canonical_deployment") or {}).get("id")==old_id,"Pre-fixture production identity changed")
            fixture=import_module("temporary-production-qa").TemporaryQA(account,resources,before)
            os.environ.update(fixture.provision(before))
        qa("preflight")
        require(current_main()==sha and project()["deployment_configs"]==before and (project().get("canonical_deployment") or {}).get("id")==old_id,"Production configuration changed before activation")
        attempted=True
        set_flag({"type":"plain_text","value":"true"})
        check_change(before,project()["deployment_configs"],True)
        require(current_main()==sha,"Main changed before production build")
        boundary="wellbeing-prod-"+secrets.token_hex(12)
        form=("--"+boundary+"\r\nContent-Disposition: form-data; name=\"branch\"\r\n\r\nmain\r\n--"+boundary+"--\r\n").encode()
        creation_attempted=True
        dep=api(PROJECT+"/deployments","POST",form,"multipart/form-data; boundary="+boundary)
        did=dep.get("id","")
        require(re.fullmatch(UUID,did) and dep.get("environment")=="production" and did!=old_id,"Unexpected release deployment")
        prior_stage=None
        for _ in range(120):
            dep=api(PROJECT+"/deployments/"+did)
            require(dep.get("environment")=="production" and dep.get("id")==did and dep.get("deployment_trigger",{}).get("metadata",{}).get("branch")=="main","Deployment boundary mismatch")
            stage=dep.get("latest_stage") or {}
            state=(stage.get("name"),stage.get("status"))
            if state!=prior_stage:
                print("Production build stage:",state,flush=True)
                prior_stage=state
            if stage.get("status") in ("failure","canceled","cancelled","skipped"): raise ValueError("Production build failed")
            if deployment_ok(dep,sha): break
            if stage.get("name")=="deploy" and stage.get("status")=="success": raise ValueError("Production commit mismatch")
            time.sleep(5)
        else: raise ValueError("Production build verification timed out")
        for _ in range(18):
            now=project()
            if (now.get("canonical_deployment") or {}).get("id")==did: break
            time.sleep(5)
        else: raise ValueError("Canonical release not verified")
        check_change(before,now["deployment_configs"],True)
        require(current_main()==sha,"Main changed during activation")
        qa("active")
        child={k:v for k,v in os.environ.items() if k not in ("PAGES_TOKEN","RESOURCE_TOKEN","CF_ACCOUNT","GH_TOKEN","GITHUB_TOKEN","R2_ACCESS_KEY_ID","R2_SECRET_ACCESS_KEY")}
        child.update(QA_PREVIEW_ORIGIN="https://kindelora.pages.dev",QA_PRODUCTION_READ_ONLY="true",QA_PLUS_TOKEN=os.environ["QA_PROD_PLUS_SESSION"],QA_FREE_TOKEN=os.environ["QA_PROD_FREE_SESSION"])
        subprocess.run(["node","wellbeing/live-approved-browser.mjs"],env=child,check=True,timeout=300)
        check_change(before,project()["deployment_configs"],True)
        require((project().get("canonical_deployment") or {}).get("id")==did,"Canonical deployment changed during verification")
        inventory(guard.BUCKETS["production"],True)
        if fixture is not None:
            fixture.cleanup()
            fixture.verify_revoked()
        qa("public-active")
        check_change(before,project()["deployment_configs"],True)
        print("PASS: production six-category activation, authenticated playback, public regression and private storage verified",flush=True)
    except BaseException:
        if attempted:
            # Never modify other configuration or payment settings. Rollback uses
            # the previously captured successful production deployment ID.
            print("Release verification unsuccessful; attempting rollback",flush=True)
            errors=[]
            try:
                live=project()["deployment_configs"]
                require(without_flag(live)==without_flag(before),"Concurrent configuration change; manual recovery required")
                set_flag(old_flag)
                check_change(before,project()["deployment_configs"],False)
            except Exception: errors.append("release flag restore")
            try:
                require(deployment_ok(api(PROJECT+"/deployments/"+old_id)),"Rollback target invalid")
                require(not creation_attempted or (did and re.fullmatch(UUID,did)),"Uncertain active deployment creation; manual reconciliation required")
                if did:
                    for _ in range(24):
                        failed=api(PROJECT+"/deployments/"+did)
                        require(failed.get("id")==did and failed.get("environment")=="production","Unexpected rollback deployment identity")
                        stage=failed.get("latest_stage") or {}
                        if stage.get("status") in ("failure","canceled","cancelled","skipped") or (stage.get("name")=="deploy" and stage.get("status")=="success"): break
                        time.sleep(5)
                    else: raise ValueError("Owned active build still pending; manual reconciliation required")
                current=(project().get("canonical_deployment") or {}).get("id")
                require(current==old_id or (did and current==did),"Unrelated canonical deployment; manual rollback required")
                if current!=old_id: api(PROJECT+"/deployments/"+old_id+"/rollback","POST")
                for _ in range(18):
                    if (project().get("canonical_deployment") or {}).get("id")==old_id: break
                    time.sleep(5)
                else: raise ValueError("Rollback canonical identity mismatch")
                qa("rollback")
            except Exception: errors.append("prior deployment rollback")
            if errors: raise RuntimeError("Rollback incomplete: "+", ".join(errors))
            print("PASS: original disabled release restored; approved package remains private",flush=True)
        raise
    finally:
        if fixture is not None:
            try:
                fixture.cleanup()
            finally:
                for key in ("QA_PROD_FREE_SESSION","QA_PROD_PLUS_SESSION"): os.environ.pop(key,None)
if __name__=="__main__":
    try: main()
    except ValueError as exc: sys.exit("BLOCKED: "+str(exc))
    except RuntimeError as exc: sys.exit("BLOCKED: "+str(exc))
    except urllib.error.HTTPError as exc: sys.exit("BLOCKED: Cloudflare HTTP "+str(exc.code))
    except Exception: sys.exit("BLOCKED: production release incomplete; verify rollback and configuration before retry")
