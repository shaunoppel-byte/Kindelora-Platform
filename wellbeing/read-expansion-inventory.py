"""Read-only inventory of the currently live production catalogue; no cloud writes."""
import hashlib
import importlib
import json
import os
import re
import urllib.request
from collections import Counter
from additive_catalogue_transport import catalogue,read_snapshot,CATALOGUE,require
TARGETS={"breathe":10,"sleep":10,"reset":10,"meditate":10,"soundscapes":15,"daily-calm":5}
BUCKET="kindelora-wellbeing-production"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def main():
    account=os.environ.get("CF_ACCOUNT","")
    pages=os.environ.get("PAGES_TOKEN","")
    resources=os.environ.get("RESOURCE_TOKEN","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and pages and resources,"Scoped credentials unavailable")
    opener=urllib.request.build_opener(NoRedirect())
    def api(path,token):
        req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+path,headers={"Authorization":"Bearer "+token,"User-Agent":"KINDELORA-QA/1.0"})
        with opener.open(req,timeout=30) as resp: result=json.load(resp)
        require(result.get("success") is True,"Cloudflare read failed")
        return result["result"]
    cfg=api("/pages/projects/kindelora",pages)["deployment_configs"]
    prod,preview=cfg["production"],cfg["preview"]
    require(prod["r2_buckets"]["WELLBEING_PRIVATE"]["name"]==BUCKET and preview["r2_buckets"]["WELLBEING_PRIVATE"]["name"]=="kindelora-wellbeing-preview","Private binding isolation failed")
    require(prod["d1_databases"]["DB"]["id"]!=preview["d1_databases"]["DB"]["id"],"D1 isolation failed")
    require(prod["env_vars"]["KINDELORA_WELLBEING_RELEASE_APPROVED"]["value"]=="true","Production Wellbeing not enabled")
    for bucket in (BUCKET,"kindelora-wellbeing-preview"):
        path="/r2/buckets/"+bucket
        require(api(path,resources).get("storage_class")=="Standard","Unexpected storage class")
        require(api(path+"/domains/managed",resources).get("enabled") is False and api(path+"/domains/custom",resources).get("domains")==[],"Bucket is not private")
    access,secret=importlib.import_module("check-existing-r2-s3").derive(account,resources)
    import boto3
    from botocore.config import Config
    client=boto3.client("s3",endpoint_url="https://"+account+".r2.cloudflarestorage.com",region_name="auto",aws_access_key_id=access,aws_secret_access_key=secret,config=Config(signature_version="s3v4",s3={"addressing_style":"path"},connect_timeout=15,read_timeout=45,retries={"total_max_attempts":2},request_checksum_calculation="when_required",response_checksum_validation="when_required"))
    snap=read_snapshot(client,BUCKET,CATALOGUE,256*1024)
    require(snap.content_type=="application/json","Unexpected catalogue type")
    rows=catalogue(snap.raw)["sessions"]
    review_path=os.path.join(os.path.dirname(__file__),"first-expansion-source-review.json")
    if os.path.isfile(review_path):
        with open(review_path) as f: review=json.load(f)
        require(hashlib.sha256(snap.raw).hexdigest()==review["baselineSha256"],"Production baseline changed; refresh expansion plan before transfer")
        proposed={r["id"] for r in review["selected"]}
        require(len(proposed)==3 and proposed.isdisjoint({r["id"] for r in rows}),"Proposed session IDs collide")
        print("PASS: exact reviewed production baseline and three collision-free proposed IDs; no writes")
    counts=Counter()
    for row in rows:
        sid=row["id"]
        detail=read_snapshot(client,BUCKET,"approved/sessions/"+sid+".json",256*1024)
        data=json.loads(detail.raw)
        require(detail.content_type=="application/json" and all(data.get(k)==row[k] for k in ("id","title","duration","approved")),"Session catalogue mismatch")
        audio=client.head_object(Bucket=BUCKET,Key="approved/audio/"+sid+".mp3")
        require(audio.get("ContentType")=="audio/mpeg" and audio.get("ContentLength",0)>0 and audio.get("Metadata",{}).get("approved")=="true" and audio.get("Metadata",{}).get("commercialrightsverified")=="true","Invalid audio metadata")
        counts[sid.rsplit("-",1)[0]]+=1
    require(read_snapshot(client,BUCKET,CATALOGUE,256*1024)==snap,"Catalogue changed during inventory")
    require(api("/pages/projects/kindelora",pages)["deployment_configs"]==cfg,"Configuration changed during inventory")
    print(json.dumps({"catalogueSha256":hashlib.sha256(snap.raw).hexdigest(),"catalogueEntries":len(rows),"categories":{k:{"present":counts[k],"target":v,"remaining":max(0,v-counts[k])} for k,v in TARGETS.items()},"storageMetadataVerified":True,"productionPlaybackVerified":False,"writes":0},indent=2))
if __name__=="__main__":
    try: main()
    except ValueError as exc: raise SystemExit("BLOCKED: "+str(exc))
    except Exception: raise SystemExit("BLOCKED: private inventory read failed; no writes attempted")
