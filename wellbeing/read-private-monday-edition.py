"""Read one existing private Monday edition; no writes to R2, no plaintext logs."""
import hashlib
import importlib
import json
import os
import pathlib
import re
import sys
import urllib.request
from urllib.error import HTTPError

BUCKET="kindelora-monday-private"
EDITION="mm-2026-12-07"
KEY="editions/"+EDITION+".json"
def require(ok,msg):
    if not ok: raise ValueError(msg)
def validate(raw):
    require(0<len(raw)<=32768,"Edition size outside bounds")
    d=json.loads(raw)
    require(isinstance(d,dict) and d.get("edition_id")==EDITION,"Unexpected edition")
    nested=d.get("content")
    paragraphs=nested.get("paragraphs") if isinstance(nested,dict) else d.get("paragraphs")
    require(isinstance(paragraphs,list) and 1<=len(paragraphs)<=40,"Invalid paragraphs")
    require(all(isinstance(x,str) and x.strip() and len(x)<=2000 for x in paragraphs),"Invalid paragraph")
    require(100<=sum(map(len,paragraphs))<=12000,"Narration text size outside bounds")
    return paragraphs
def main():
    account=os.environ.get("CF_ACCOUNT","")
    resource=os.environ.get("RESOURCE_TOKEN","")
    pages=os.environ.get("PAGES_TOKEN","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and resource and pages,"Existing credentials unavailable")
    helper=importlib.import_module("check-existing-r2-s3")
    guard=helper.guard
    opener=urllib.request.build_opener(guard.NoRedirect())
    def api(path,token):
        request=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+path,headers={"Authorization":"Bearer "+token})
        with opener.open(request,timeout=20) as response:
            d=json.load(response)
        require(d.get("success") is True,"Metadata unavailable")
        return d["result"]
    def configuration():
        cfg=api("/pages/projects/kindelora",pages)["deployment_configs"]
        production=cfg["production"].get("r2_buckets") or {}
        preview=cfg["preview"].get("r2_buckets") or {}
        require(production.get("PRIVATE_MONDAY_MEDIA",{}).get("name")==BUCKET and all(v.get("name")!=BUCKET for v in preview.values()),"Private binding mismatch")
        path="/r2/buckets/"+BUCKET
        require(api(path,resource).get("storage_class")=="Standard" and api(path+"/domains/managed",resource).get("enabled") is False and api(path+"/domains/custom",resource).get("domains")==[],"Bucket privacy not verified")
        return cfg
    before=configuration()
    access,secret=helper.derive(account,resource)
    import boto3
    from botocore.config import Config
    client=boto3.client("s3",endpoint_url="https://"+account+".r2.cloudflarestorage.com",region_name="auto",aws_access_key_id=access,aws_secret_access_key=secret,config=Config(signature_version="s3v4",s3={"addressing_style":"path"},connect_timeout=15,read_timeout=30,retries={"total_max_attempts":1}))
    obj=client.get_object(Bucket=BUCKET,Key=KEY)
    try: raw=obj["Body"].read(32769)
    finally: obj["Body"].close()
    paragraphs=validate(raw)
    require(configuration()==before,"Configuration changed")
    root=pathlib.Path(os.environ["RUNNER_TEMP"])/"monday-seren-private"
    root.mkdir(mode=0o700,exist_ok=False)
    path=root/"edition.json"
    with path.open("xb") as f: f.write(raw)
    path.chmod(0o600)
    print("PASS: exact existing private edition retrieved; paragraphs="+str(len(paragraphs))+" sourceSHA256="+hashlib.sha256(raw).hexdigest()+"; no writes")
if __name__=="__main__":
    try: main()
    except Exception: sys.exit("BLOCKED: private Monday read or validation failed; no private content or credentials emitted")
