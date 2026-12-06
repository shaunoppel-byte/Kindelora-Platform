"""Retire only the exact isolated QA deployment after a verified disabled replacement."""
import json
import re
import secrets
import time
import urllib.error
import urllib.request

def require(ok,msg):
    if not ok: raise ValueError(msg)
UUID=r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"
BRANCH="wellbeing-first-expansion-runtime"
COMMIT="4052b6e7b732965e15ea002e8eb1bb8c6968c4d4"
PROJECT="/pages/projects/kindelora"
def owned(dep):
    meta=dep.get("deployment_trigger",{}).get("metadata",{})
    return dep.get("environment")=="preview" and meta.get("branch")==BRANCH and meta.get("commit_hash")==COMMIT and bool(re.fullmatch(UUID,dep.get("id","")))
def retire(api,opener,base,pages,old_id,expected_config,replacement_id=None):
    require(re.fullmatch(UUID,old_id),"Invalid test deployment ID")
    def config():
        current=api(PROJECT,pages)["deployment_configs"]
        require(current==expected_config,"Unexpected configuration change")
        for env in ("preview","production"):
            flag=(current[env].get("env_vars") or {}).get("KINDELORA_WELLBEING_RELEASE_APPROVED")
            require(flag=={"type":"plain_text","value":"true"} if env=="production" else flag is None or flag=={"type":"plain_text","value":"false"},"Unexpected release flag")
    config()
    print("Retirement preflight: production active and Preview inactive")
    old=api(PROJECT+"/deployments/"+old_id,pages)
    require(owned(old) and old["id"]==old_id,"Unexpected test deployment identity")
    print("Retirement preflight: exact original deployment verified")
    if replacement_id:
        require(re.fullmatch(UUID,replacement_id) and replacement_id!=old_id,"Invalid replacement ID")
        replacement=api(PROJECT+"/deployments/"+replacement_id,pages)
        require(owned(replacement),"Existing replacement ownership mismatch")
        print("Retirement: reusing existing disabled replacement")
    else:
        boundary="wellbeing-cleanup-"+secrets.token_hex(12)
        form=("--"+boundary+"\r\nContent-Disposition: form-data; name=\"branch\"\r\n\r\n"+BRANCH+"\r\n--"+boundary+"--\r\n").encode()
        replacement=api(PROJECT+"/deployments",pages,"POST",form,"multipart/form-data; boundary="+boundary)
    require(replacement.get("environment")=="preview" and replacement.get("deployment_trigger",{}).get("metadata",{}).get("branch")==BRANCH and re.fullmatch(UUID,replacement.get("id","")) and replacement["id"]!=old_id,"Unexpected replacement deployment")
    rid=replacement["id"]
    print("Retirement: dedicated disabled replacement identified")
    prior_stage=None
    for _ in range(120):
        replacement=api(PROJECT+"/deployments/"+rid,pages)
        require(replacement.get("environment")=="preview" and replacement.get("deployment_trigger",{}).get("metadata",{}).get("branch")==BRANCH and replacement.get("id")==rid,"Replacement boundary changed")
        stage=replacement.get("latest_stage") or {}
        state=(stage.get("name"),stage.get("status"))
        if state!=prior_stage:
            print("Disabled replacement stage:",state,flush=True)
            prior_stage=state
        if stage.get("status") in ("failure","canceled","cancelled","skipped"): raise ValueError("Disabled replacement build failed")
        if stage.get("name")=="deploy" and stage.get("status")=="success":
            require(owned(replacement),"Replacement commit mismatch")
            break
        time.sleep(5)
    else: raise ValueError("Disabled replacement build timed out")
    origin=replacement.get("url","").rstrip("/")
    require(re.fullmatch(r"https://[a-z0-9-]+\.kindelora\.pages\.dev",origin),"Unexpected replacement origin")
    # A Pages build marked deployed may still be propagating. Retry only bounded
    # read-only probes; never delete until the replacement returns the exact guard.
    verified=False
    for _ in range(12):
        req=urllib.request.Request(origin+"/api/wellbeing/access",headers={"User-Agent":"KINDELORA-QA/1.0 (+https://kindelora.pages.dev)","Cache-Control":"no-store"})
        try:
            try: response=opener.open(req,timeout=15)
            except urllib.error.HTTPError as exc: response=exc
            with response:
                status=response.status
                if status==503 and "no-store" in response.headers.get("Cache-Control",""):
                    verified=json.load(response).get("reason")=="wellbeing_not_released"
                if verified: break
                print("Replacement guard not ready; HTTP",status)
        except (urllib.error.URLError,TimeoutError,ValueError):
            print("Replacement guard not ready; transient probe error")
        time.sleep(5)
    require(verified,"Replacement release guard failed after bounded retries")
    config()
    print("PASS: live disabled replacement verified before deletion")
    # Cloudflare disallows deleting a branch's latest deployment. The verified
    # replacement moves its alias before deleting this exact older test snapshot.
    req=urllib.request.Request(base+PROJECT+"/deployments/"+old_id+"?force=true",method="DELETE",headers={"Authorization":"Bearer "+pages})
    with opener.open(req,timeout=20) as r: require(json.load(r).get("success") is True,"Test deployment deletion failed")
    try:
        api(PROJECT+"/deployments/"+old_id,pages)
    except urllib.error.HTTPError as exc:
        require(exc.code==404,"Deletion readback failed")
    else: raise ValueError("Old test deployment still exists")
    config()
    print("PASS: verified disabled Preview replacement, exact prior test deployment deleted; production unchanged")
