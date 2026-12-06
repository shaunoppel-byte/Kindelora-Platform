"""Stage the audited first expansion in private Preview only; preserve production."""
import hashlib
import importlib
import json
import os
import pathlib
import re
import subprocess
import sys
import urllib.request
from third_expansion_plan import BASELINE,CONFIRM,load_package,proposed
from additive_catalogue_transport import (CATALOGUE,require,sha,read_snapshot,catalogue,assert_additive,publish_catalogue,restore_catalogue)
PREVIEW="kindelora-wellbeing-preview"
PRODUCTION="kindelora-wellbeing-production"
IDS=("soundscapes-06","soundscapes-07")
ROOT=pathlib.Path(__file__).resolve().parent
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def stage(client,baseline,rows,items):
    from botocore.exceptions import ClientError
    proposed=catalogue(baseline.raw)
    proposed["sessions"]+=rows
    raw=json.dumps(proposed,separators=(",",":"),ensure_ascii=False).encode()
    assert_additive(baseline.raw,raw)
    existing=set()
    for key,(data,ctype,meta) in items.items():
        try: snap=read_snapshot(client,PREVIEW,key)
        except ClientError as exc:
            if exc.response.get("ResponseMetadata",{}).get("HTTPStatusCode")!=404: raise
            continue
        require(snap.raw==data and snap.content_type==ctype and snap.metadata==meta,"Existing Preview object mismatch")
        existing.add(key)
    require(read_snapshot(client,PREVIEW,CATALOGUE)==baseline,"Preview baseline changed")
    for key,(data,ctype,meta) in items.items():
        if key not in existing:
            client.put_object(Bucket=PREVIEW,Key=key,Body=data,ContentType=ctype,Metadata=meta,IfNoneMatch="*")
        snap=read_snapshot(client,PREVIEW,key)
        require(snap.raw==data and snap.content_type==ctype and snap.metadata==meta,"Preview object readback mismatch")
    published=publish_catalogue(client,PREVIEW,baseline,raw,{k:sha(v[0]) for k,v in items.items()},sha(baseline.raw),sha(raw))
    return published
def main():
    require(os.environ.get("CONFIRM")==CONFIRM,"Explicit free-tier capacity confirmation required")
    account=os.environ.get("CF_ACCOUNT","");pages=os.environ.get("PAGES_TOKEN","");resources=os.environ.get("RESOURCE_TOKEN","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and pages and resources,"Scoped credentials unavailable")
    rows,items=load_package()
    opener=urllib.request.build_opener(NoRedirect())
    def api(path,token):
        req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+path,headers={"Authorization":"Bearer "+token,"User-Agent":"KINDELORA-QA/1.0"})
        with opener.open(req,timeout=30) as resp: result=json.load(resp)
        require(result.get("success") is True,"Cloudflare read failed")
        return result["result"]
    def config():
        cfg=api("/pages/projects/kindelora",pages)["deployment_configs"]
        prod,prev=cfg["production"],cfg["preview"]
        require(prod["r2_buckets"]["WELLBEING_PRIVATE"]["name"]==PRODUCTION and prev["r2_buckets"]["WELLBEING_PRIVATE"]["name"]==PREVIEW,"Private binding isolation failed")
        require(prod["d1_databases"]["DB"]["id"]!=prev["d1_databases"]["DB"]["id"],"D1 isolation failed")
        require(prod["env_vars"]["KINDELORA_WELLBEING_RELEASE_APPROVED"]["value"]=="true","Production must remain enabled")
        for bucket in (PRODUCTION,PREVIEW):
            path="/r2/buckets/"+bucket
            require(api(path,resources).get("storage_class")=="Standard","Unexpected storage class")
            require(api(path+"/domains/managed",resources).get("enabled") is False and api(path+"/domains/custom",resources).get("domains")==[],"Bucket not private")
        return cfg
    before=config()
    access,secret=importlib.import_module("check-existing-r2-s3").derive(account,resources)
    import boto3
    from botocore.config import Config
    client=boto3.client("s3",endpoint_url="https://"+account+".r2.cloudflarestorage.com",region_name="auto",aws_access_key_id=access,aws_secret_access_key=secret,config=Config(signature_version="s3v4",s3={"addressing_style":"path"},connect_timeout=15,read_timeout=45,retries={"total_max_attempts":1},request_checksum_calculation="when_required",response_checksum_validation="when_required"))
    prod=read_snapshot(client,PRODUCTION,CATALOGUE)
    preview=read_snapshot(client,PREVIEW,CATALOGUE)
    require(sha(prod.raw)==BASELINE,"Production baseline differs")
    expected=proposed(prod.raw,rows)
    require(preview.raw in (prod.raw,expected),"Preview baseline differs; reconcile before transfer")
    require(set(IDS).isdisjoint(r["id"] for r in catalogue(prod.raw)["sessions"]),"Existing ID collision")
    # Verify existing ten masters match between Preview and production before staging.
    for row in catalogue(prod.raw)["sessions"]:
        for folder,extension in (("audio","mp3"),("sessions","json")):
            key=f"approved/{folder}/{row['id']}.{extension}"
            a=read_snapshot(client,PRODUCTION,key);b=read_snapshot(client,PREVIEW,key)
            require((a.raw,a.content_type,a.metadata)==(b.raw,b.content_type,b.metadata),"Existing Preview master differs")
    if preview.raw==expected:
        for key,(data,ctype,meta) in items.items():
            snap=read_snapshot(client,PREVIEW,key)
            require((snap.raw,snap.content_type,snap.metadata)==(data,ctype,meta),"Previously staged object mismatch")
        published=preview
    else:
        published=stage(client,preview,rows,items)
    try:
        require(read_snapshot(client,PRODUCTION,CATALOGUE)==prod and config()==before,"Production catalogue or configuration changed")
    except Exception:
        if preview.raw!=expected: restore_catalogue(client,PREVIEW,preview,published)
        raise
    print(json.dumps({"previewEntries":len(catalogue(published.raw)["sessions"]),"previewSha256":sha(published.raw),"productionEntries":len(catalogue(prod.raw)["sessions"]),"productionWrites":0,"previewStorageVerified":True,"livePlaybackVerified":False},indent=2))
if __name__=="__main__":
    try: main()
    except ValueError as exc: sys.exit("BLOCKED: "+str(exc))
    except Exception: sys.exit("BLOCKED: Preview transfer failed; reconcile any partial writes before retry")
