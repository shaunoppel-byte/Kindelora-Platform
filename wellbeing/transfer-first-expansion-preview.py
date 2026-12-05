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
from additive_catalogue_transport import (CATALOGUE,require,sha,read_snapshot,catalogue,assert_additive,publish_catalogue,restore_catalogue)
PREVIEW="kindelora-wellbeing-preview"
PRODUCTION="kindelora-wellbeing-production"
IDS=("soundscapes-02","soundscapes-03","soundscapes-04")
ROOT=pathlib.Path(__file__).resolve().parent
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def load_package(root):
    subprocess.run(["node","wellbeing/audit-upload-plan.mjs",str(root)],check=True,timeout=120)
    review=json.loads((ROOT/"first-expansion-source-review.json").read_text())
    pins={p["candidate"]:p for p in json.loads((ROOT/"nps-batch-02-technical-evidence.json").read_text())["recordings"]}
    rows=catalogue((root/"catalogue.json").read_bytes())["sessions"]
    require(tuple(r["id"] for r in rows)==IDS,"Unexpected package IDs")
    items={}
    for choice,row in zip(review["selected"],rows):
        sid=row["id"];pin=pins[choice["candidate"]]
        require(choice["id"]==sid and row["title"]==choice["title"] and row["duration"]==round(pin["duration"]),"Package metadata mismatch")
        audio=(root/"audio"/(sid+".mp3")).read_bytes()
        require(len(audio)==pin["sourceBytes"] and sha(audio)==pin["sourceSha256"],"Original audio pin mismatch")
        detail=(root/"sessions"/(sid+".json")).read_bytes()
        require(all(json.loads(detail).get(k)==row[k] for k in ("id","title","duration","approved")),"Session mismatch")
        items["approved/audio/"+sid+".mp3"]=(audio,"audio/mpeg",{"approved":"true","commercialrightsverified":"true"})
        items["approved/sessions/"+sid+".json"]=(detail,"application/json",{})
    require(sum(len(x[0]) for x in items.values())<=75_000_000,"Expansion exceeds storage bound")
    return review,rows,items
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
    require(os.environ.get("CONFIRM")=="FIRST_EXPANSION_PREVIEW_FREE_HEADROOM_VERIFIED","Explicit free-tier capacity confirmation required")
    account=os.environ.get("CF_ACCOUNT","");pages=os.environ.get("PAGES_TOKEN","");resources=os.environ.get("RESOURCE_TOKEN","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and pages and resources,"Scoped credentials unavailable")
    review,rows,items=load_package(pathlib.Path(os.environ["RUNNER_TEMP"])/"first-expansion"/"package")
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
    require(sha(prod.raw)==review["baselineSha256"] and preview.raw==prod.raw,"Production/Preview baseline differs; reconcile before transfer")
    require(set(IDS).isdisjoint(r["id"] for r in catalogue(prod.raw)["sessions"]),"Existing ID collision")
    # Verify existing six masters match between Preview and production before staging.
    for row in catalogue(prod.raw)["sessions"]:
        for folder,extension in (("audio","mp3"),("sessions","json")):
            key=f"approved/{folder}/{row['id']}.{extension}"
            a=read_snapshot(client,PRODUCTION,key);b=read_snapshot(client,PREVIEW,key)
            require((a.raw,a.content_type,a.metadata)==(b.raw,b.content_type,b.metadata),"Existing Preview master differs")
    published=stage(client,preview,rows,items)
    try:
        require(read_snapshot(client,PRODUCTION,CATALOGUE)==prod and config()==before,"Production catalogue or configuration changed")
    except Exception:
        restore_catalogue(client,PREVIEW,preview,published)
        raise
    print(json.dumps({"previewEntries":len(catalogue(published.raw)["sessions"]),"previewSha256":sha(published.raw),"productionEntries":len(catalogue(prod.raw)["sessions"]),"productionWrites":0,"previewStorageVerified":True,"livePlaybackVerified":False},indent=2))
if __name__=="__main__":
    try: main()
    except ValueError as exc: sys.exit("BLOCKED: "+str(exc))
    except Exception: sys.exit("BLOCKED: Preview transfer failed; reconcile any partial writes before retry")
