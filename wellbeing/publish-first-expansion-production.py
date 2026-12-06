"""Publish only the three audited new masters, after successful live Preview QA."""
import importlib
import json
import os
import pathlib
import re
import subprocess
import sys
import urllib.request
from first_expansion_release_policy import release_mode,installed_required
from additive_catalogue_transport import (CATALOGUE,require,sha,read_snapshot,catalogue,assert_additive,publish_catalogue,restore_catalogue)
PREVIEW="kindelora-wellbeing-preview"
PRODUCTION="kindelora-wellbeing-production"
BASELINE="c3d2d333ff2955738c8473f890081328abbe3b1adb27cd3fd31efde973406dbf"
EXPANDED="039b525cd2b3ef0c62d6485ac79996432a39f77997b1fd76b47124f2fae5031c"
IDS=("soundscapes-02","soundscapes-03","soundscapes-04")
ORIGIN="https://kindelora.pages.dev"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def check_catalogues(prod,preview):
    require(sha(prod.raw)==BASELINE and sha(preview.raw)==EXPANDED,"Catalogue pins changed; stop")
    added=assert_additive(prod.raw,preview.raw)
    require(len(catalogue(prod.raw)["sessions"])==6 and tuple(r["id"] for r in added)==IDS,"Unexpected expansion")
    return added
def stage(client,baseline,preview,items):
    from botocore.exceptions import ClientError
    added=check_catalogues(baseline,preview)
    keys={f"approved/{folder}/{sid}.{ext}" for sid in IDS for folder,ext in (("audio","mp3"),("sessions","json"))}
    require(set(items)==keys,"Unexpected staging objects")
    existing=set()
    for key,obj in items.items():
        try: found=read_snapshot(client,PRODUCTION,key)
        except ClientError as exc:
            if exc.response.get("ResponseMetadata",{}).get("HTTPStatusCode")!=404: raise
            continue
        require((found.raw,found.content_type,found.metadata)==(obj.raw,obj.content_type,obj.metadata),"Existing production object conflict")
        existing.add(key)
    require(read_snapshot(client,PRODUCTION,CATALOGUE)==baseline and read_snapshot(client,PREVIEW,CATALOGUE)==preview,"Catalogue changed")
    for key,obj in items.items():
        if key not in existing:
            client.put_object(Bucket=PRODUCTION,Key=key,Body=obj.raw,ContentType=obj.content_type,Metadata=obj.metadata,IfNoneMatch="*")
        found=read_snapshot(client,PRODUCTION,key)
        require((found.raw,found.content_type,found.metadata)==(obj.raw,obj.content_type,obj.metadata),"Production object readback mismatch")
    return publish_catalogue(client,PRODUCTION,baseline,preview.raw,{k:sha(v.raw) for k,v in items.items()},BASELINE,EXPANDED)
def main():
    mode=release_mode(os.environ.get("CONFIRM",""))
    require(os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform","Unexpected release branch")
    require(os.environ.get("PREVIEW_QA_PASSED")=="true" and os.environ.get("PREVIEW_RELEASE_MODE")==mode,"Same-run live Preview acceptance for the explicitly confirmed release mode required")
    print("Explicit production release mode:",mode,flush=True)
    account=os.environ.get("CF_ACCOUNT","");pages=os.environ.get("PAGES_TOKEN","");resources=os.environ.get("RESOURCE_TOKEN","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and pages and resources,"Scoped credentials unavailable")
    opener=urllib.request.build_opener(NoRedirect())
    def api(path,token):
        req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+path,headers={"Authorization":"Bearer "+token,"User-Agent":"KINDELORA-QA/1.0"})
        with opener.open(req,timeout=30) as resp: result=json.load(resp)
        require(result.get("success") is True,"Cloudflare read failed")
        return result["result"]
    def project():
        p=api("/pages/projects/kindelora",pages)
        cfg=p["deployment_configs"];prod,prev=cfg["production"],cfg["preview"]
        require(p.get("production_branch")=="main" and prod["r2_buckets"]["WELLBEING_PRIVATE"]["name"]==PRODUCTION and prev["r2_buckets"]["WELLBEING_PRIVATE"]["name"]==PREVIEW,"Private binding isolation failed")
        require(prod["d1_databases"]["DB"]["id"]!=prev["d1_databases"]["DB"]["id"],"D1 isolation failed")
        require(prod["env_vars"]["KINDELORA_WELLBEING_RELEASE_APPROVED"]=={"type":"plain_text","value":"true"},"Production release must stay active")
        require((prev.get("env_vars") or {}).get("KINDELORA_WELLBEING_RELEASE_APPROVED") in (None,{"type":"plain_text","value":"false"}),"Preview cleanup incomplete")
        dep=p.get("canonical_deployment") or {};meta=(dep.get("deployment_trigger") or {}).get("metadata") or {}
        require(dep.get("environment")=="production" and meta.get("branch")=="main" and meta.get("commit_hash")==os.environ.get("GITHUB_SHA") and (dep.get("latest_stage") or {}).get("status")=="success","Exact current main production deployment not yet verified")
        for bucket in (PRODUCTION,PREVIEW):
            path="/r2/buckets/"+bucket
            require(api(path,resources).get("storage_class")=="Standard" and api(path+"/domains/managed",resources).get("enabled") is False and api(path+"/domains/custom",resources).get("domains")==[],"Bucket privacy or storage class failed")
        return cfg,dep["id"]
    before,dep_id=project()
    access,secret=importlib.import_module("check-existing-r2-s3").derive(account,resources)
    import boto3
    from botocore.config import Config
    client=boto3.client("s3",endpoint_url="https://"+account+".r2.cloudflarestorage.com",region_name="auto",aws_access_key_id=access,aws_secret_access_key=secret,config=Config(signature_version="s3v4",s3={"addressing_style":"path"},connect_timeout=15,read_timeout=45,retries={"total_max_attempts":1},request_checksum_calculation="when_required",response_checksum_validation="when_required"))
    baseline=read_snapshot(client,PRODUCTION,CATALOGUE)
    preview=read_snapshot(client,PREVIEW,CATALOGUE)
    added=check_catalogues(baseline,preview)
    # Rebuild package from original publisher files and verify exact Preview bytes.
    loader=importlib.import_module("transfer-first-expansion-preview")
    _,rows,package=loader.load_package(pathlib.Path(os.environ["RUNNER_TEMP"])/"first-expansion"/"package")
    require(rows==added,"Approved package differs from published Preview")
    items={}
    for key,(data,ctype,metadata) in package.items():
        obj=read_snapshot(client,PREVIEW,key)
        require((obj.raw,obj.content_type,obj.metadata)==(data,ctype,metadata),"Preview package differs from audited originals")
        items[key]=obj
    for row in catalogue(baseline.raw)["sessions"]:
        for folder,extension in (("audio","mp3"),("sessions","json")):
            key=f"approved/{folder}/{row['id']}.{extension}"
            a=read_snapshot(client,PRODUCTION,key);b=read_snapshot(client,PREVIEW,key)
            require((a.raw,a.content_type,a.metadata)==(b.raw,b.content_type,b.metadata),"Original production/Preview master mismatch")
    fixture=importlib.import_module("temporary-production-qa").TemporaryQA(account,resources,before)
    published=None
    def qa(phase,child):
        subprocess.run(["node","--experimental-default-type=module","wellbeing/production-release-qa.mjs",phase],env=child,check=True,timeout=180)
    child={k:v for k,v in os.environ.items() if not re.search(r"TOKEN|SECRET|PASSWORD|CF_ACCOUNT|GH_TOKEN|R2_ACCESS",k,re.I)}
    child["RELEASE_MODE"]="activate-temporary-qa"
    try:
        sessions=fixture.provision(before)
        child.update(sessions)
        qa("active",child)
        # Verify the currently deployed catalogue guard rejects every unlisted new ID.
        for sid in IDS:
            for endpoint in ("audio","session"):
                req=urllib.request.Request(ORIGIN+"/api/wellbeing/"+endpoint+"?id="+sid,headers={"Cookie":"kindelora_session="+sessions["QA_PROD_PLUS_SESSION"],"User-Agent":"KINDELORA-QA/1.0 (+https://kindelora.pages.dev)"})
                try:
                    with opener.open(req,timeout=20): raise ValueError("Unpublished ID unexpectedly accessible")
                except urllib.error.HTTPError as error:
                    require(error.code==404 and "no-store" in error.headers.get("Cache-Control",""),"Publication gate not verified")
        require(project()==(before,dep_id),"Production deployment or configuration changed")
        published=stage(client,baseline,preview,items)
        child.update(QA_PREVIEW_ORIGIN=ORIGIN,QA_PRODUCTION_READ_ONLY="true",QA_PLUS_TOKEN=sessions["QA_PROD_PLUS_SESSION"],QA_FREE_TOKEN=sessions["QA_PROD_FREE_SESSION"],QA_FIRST_EXPANSION="true")
        subprocess.run(["node","--experimental-default-type=module","wellbeing/live-approved-browser.mjs"],env=child,check=True,timeout=420)
        require(project()==(before,dep_id) and read_snapshot(client,PRODUCTION,CATALOGUE)==published and read_snapshot(client,PREVIEW,CATALOGUE)==preview,"Final production readback changed")
        fixture.cleanup()
        fixture.verify_revoked()
        qa("public-active",child)
        require(project()==(before,dep_id),"Production configuration changed")
        print("PASS: nine recordings published and live exact audio/browser QA verified; original six preserved, temporary QA removed, no commercial changes; previewInstalledDesktopPwaVerified="+str(installed_required(mode)).lower()+"; physical mobile installation not verified")
    except BaseException:
        if published is not None:
            restore_catalogue(client,PRODUCTION,baseline,published)
            print("PASS: original six-recording catalogue conditionally restored; staged objects retained but unlisted")
        raise
    finally:
        fixture.cleanup()
if __name__=="__main__":
    try: main()
    except ValueError as exc: sys.exit("BLOCKED: "+str(exc))
    except Exception: sys.exit("BLOCKED: production release incomplete; verify catalogue and fixture state before retry")
