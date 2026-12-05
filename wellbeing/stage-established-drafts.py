"""Stage exact unapproved candidates into private Preview only; no approved keys or catalogue writes."""
import hashlib
import importlib
import json
import os
import pathlib
import re
import sys
import urllib.request
from additive_catalogue_transport import read_snapshot,require
BUCKET="kindelora-wellbeing-preview"
PREFIX="drafts/established/batch-01/"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def candidates(root,pins):
    require(len(pins)==2 and {p["candidate"] for p in pins}=={"forest-creek","amazon-toucans"},"Unexpected candidates")
    items=[]
    for p in pins:
        require(p["approved"] is False and p["deploymentVerified"] is False and p["fullDecodeVerified"] is True,"Unexpected approval or evidence")
        require(re.fullmatch(r"[a-f0-9]{64}",p["mp3Sha256"]),"Invalid pin")
        path=root/(p["candidate"]+".mp3")
        require(path.is_file() and not path.is_symlink() and path.stat().st_size==p["mp3Bytes"] and 0<p["mp3Bytes"]<=12_000_000,"Unexpected candidate file")
        raw=path.read_bytes()
        require(hashlib.sha256(raw).hexdigest()==p["mp3Sha256"],"Exact QA master mismatch")
        items.append((PREFIX+p["candidate"]+"/"+p["mp3Sha256"]+".mp3",raw))
    require(sum(len(x[1]) for x in items)<=24_000_000,"Batch size exceeds limit")
    return items
def stage(client,items):
    from botocore.exceptions import ClientError
    existing=set()
    meta={"approved":"false","commercialrightsverified":"false"}
    for key,raw in items:
        require(re.fullmatch(r"drafts/established/batch-01/(?:forest-creek|amazon-toucans)/[a-f0-9]{64}\.mp3",key) and key.endswith(hashlib.sha256(raw).hexdigest()+".mp3"),"Unexpected staging key")
        try:
            snap=read_snapshot(client,BUCKET,key,12_000_000)
        except ClientError as exc:
            if exc.response.get("ResponseMetadata",{}).get("HTTPStatusCode")!=404: raise
            continue
        require(snap.raw==raw and snap.content_type=="audio/mpeg" and snap.metadata==meta,"Existing draft mismatch")
        existing.add(key)
    for key,raw in items:
        if key not in existing:
            client.put_object(Bucket=BUCKET,Key=key,Body=raw,ContentType="audio/mpeg",Metadata=meta,IfNoneMatch="*")
        snap=read_snapshot(client,BUCKET,key,12_000_000)
        require(snap.raw==raw and snap.content_type=="audio/mpeg" and snap.metadata==meta,"Private readback mismatch")
        print("PASS:",key.split("/")[-2],"exact private draft readback",hashlib.sha256(raw).hexdigest())
def main():
    require(os.environ.get("CONFIRM")=="ESTABLISHED_BATCH_01_PRIVATE_DRAFT_FREE_HEADROOM_VERIFIED","Explicit free-tier confirmation required")
    account=os.environ.get("CF_ACCOUNT","")
    pages=os.environ.get("PAGES_TOKEN","")
    resources=os.environ.get("RESOURCE_TOKEN","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and pages and resources,"Scoped credentials unavailable")
    root=pathlib.Path(os.environ["RUNNER_TEMP"])/"established-batch"
    pins=json.loads(pathlib.Path("wellbeing/established-batch-01-technical-evidence.json").read_text())["recordings"]
    items=candidates(root,pins)
    opener=urllib.request.build_opener(NoRedirect())
    def api(path,token):
        req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+path,headers={"Authorization":"Bearer "+token,"User-Agent":"KINDELORA-QA/1.0"})
        with opener.open(req,timeout=30) as resp: result=json.load(resp)
        require(result.get("success") is True,"Cloudflare read failed")
        return result["result"]
    def verify():
        cfg=api("/pages/projects/kindelora",pages)["deployment_configs"]
        prod,prev=cfg["production"],cfg["preview"]
        require(prod["r2_buckets"]["WELLBEING_PRIVATE"]["name"]=="kindelora-wellbeing-production" and prev["r2_buckets"]["WELLBEING_PRIVATE"]["name"]==BUCKET,"Private binding isolation failed")
        require(prod["d1_databases"]["DB"]["id"]!=prev["d1_databases"]["DB"]["id"],"D1 isolation failed")
        for bucket in (BUCKET,"kindelora-wellbeing-production"):
            p="/r2/buckets/"+bucket
            require(api(p,resources).get("storage_class")=="Standard","Unexpected storage class")
            require(api(p+"/domains/managed",resources).get("enabled") is False and api(p+"/domains/custom",resources).get("domains")==[],"Bucket not private")
        return cfg
    before=verify()
    access,secret=importlib.import_module("check-existing-r2-s3").derive(account,resources)
    import boto3
    from botocore.config import Config
    client=boto3.client("s3",endpoint_url="https://"+account+".r2.cloudflarestorage.com",region_name="auto",aws_access_key_id=access,aws_secret_access_key=secret,config=Config(signature_version="s3v4",s3={"addressing_style":"path"},connect_timeout=15,read_timeout=45,retries={"total_max_attempts":1},request_checksum_calculation="when_required",response_checksum_validation="when_required"))
    stage(client,items)
    require(verify()==before,"Configuration changed during staging")
    print("PASS: two exact private draft masters; no approved catalogue, production objects, release flags or member records changed.")
if __name__=="__main__":
    try: main()
    except ValueError as exc: sys.exit("BLOCKED: "+str(exc))
    except Exception: sys.exit("BLOCKED: private draft stage failed; reconcile any partial writes before retry")
