"""First-release transport only. No configuration edits, overwrite, payment or activation."""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys
import urllib.request

BUCKETS={"preview":"kindelora-wellbeing-preview","production":"kindelora-wellbeing-production"}
def require(ok,msg):
    if not ok: raise ValueError(msg)
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def check_config(account,pages,resources):
    opener=urllib.request.build_opener(NoRedirect())
    def get(path,token):
        req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+path,headers={"Authorization":"Bearer "+token,"User-Agent":"KINDELORA-QA/1.0"})
        with opener.open(req,timeout=30) as r: payload=json.load(r)
        require(payload.get("success") is True,"API read unsuccessful")
        return payload["result"]
    cfg=get("/pages/projects/kindelora",pages)["deployment_configs"]
    for env,bucket in BUCKETS.items():
        d=cfg[env]
        require((d.get("r2_buckets") or {}).get("WELLBEING_PRIVATE",{}).get("name")==bucket,"Wrong private binding")
        flag=(d.get("env_vars") or {}).get("KINDELORA_WELLBEING_RELEASE_APPROVED")
        require(flag is None or flag=={"type":"plain_text","value":"false"},"Release flag must be inactive")
        path="/r2/buckets/"+bucket
        require(get(path,resources).get("storage_class")=="Standard","Unexpected storage class")
        require(get(path+"/domains/managed",resources).get("enabled") is False and get(path+"/domains/custom",resources).get("domains")==[],"Bucket not private")
    pd=(cfg["production"].get("d1_databases") or {}).get("DB",{}).get("id")
    sd=(cfg["preview"].get("d1_databases") or {}).get("DB",{}).get("id")
    require(pd and sd and pd!=sd,"Database isolation failed")
    return cfg
def load_items(root):
    root=root.resolve()
    subprocess.run(["node","wellbeing/validate-approved-six.mjs",str(root)],check=True,timeout=240)
    plan=json.loads((root/"upload-plan.json").read_text())
    items=[]
    for p in plan:
        file=(root/p["file"]).resolve()
        require(file.is_relative_to(root) and file.is_file(),"Invalid package file")
        raw=file.read_bytes()
        require(0<len(raw)<=8_000_000,"Unexpected object size")
        metadata={"approved":"true","commercialrightsverified":"true"} if p["contentType"]=="audio/mpeg" else {}
        items.append((p["key"],raw,p["contentType"],metadata))
    require(len(items)==13 and items[-1][0]=="approved/catalogue.json" and sum(len(x[1]) for x in items)<30_000_000,"Unexpected package bounds")
    return items
def verify_object(client,bucket,item):
    key,raw,ctype,metadata=item
    r=client.get_object(Bucket=bucket,Key=key)
    try: content=r["Body"].read(len(raw)+1)
    finally: r["Body"].close()
    require(content==raw and r.get("ContentType")==ctype and r.get("Metadata",{})==metadata,"Existing object or metadata mismatch: "+key)
def upload(client,bucket,items):
    from botocore.exceptions import ClientError
    existing=set()
    # Preflight entire package before first write. Resume identical partial transfers only.
    for item in items:
        try:
            verify_object(client,bucket,item)
            existing.add(item[0])
        except ClientError as exc:
            if exc.response.get("ResponseMetadata",{}).get("HTTPStatusCode")!=404: raise
    require("approved/catalogue.json" not in existing or len(existing)==len(items),"Existing catalogue with missing objects; stop")
    for key,raw,ctype,metadata in items:
        if key not in existing:
            client.put_object(Bucket=bucket,Key=key,Body=raw,ContentType=ctype,Metadata=metadata,IfNoneMatch="*")
        verify_object(client,bucket,(key,raw,ctype,metadata))
        print("PASS:",key,hashlib.sha256(raw).hexdigest(),"metadata and exact readback")
def main():
    require(len(sys.argv)==3 and sys.argv[1] in BUCKETS,"Usage: upload-approved-six.py preview|production PRIVATE_PACKAGE")
    env=sys.argv[1]
    require(os.environ.get("CONFIRM")=="APPROVED_SIX_"+env.upper()+"_FREE_HEADROOM_VERIFIED","Explicit environment approval missing")
    if env=="production":
        require(os.environ.get("STAGING_ACCEPTED")=="LIVE_WEBSITE_AND_INSTALLED_APP_VERIFIED","Staging acceptance missing")
    account=os.environ.get("CF_ACCOUNT","")
    pages=os.environ.get("PAGES_TOKEN","")
    resources=os.environ.get("RESOURCE_TOKEN","")
    access=os.environ.get("R2_ACCESS_KEY_ID","")
    secret=os.environ.get("R2_SECRET_ACCESS_KEY","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and pages and resources and access and secret,"Required scoped credentials unavailable")
    items=load_items(pathlib.Path(sys.argv[2]))
    before=check_config(account,pages,resources)
    import boto3
    from botocore.config import Config
    client=boto3.client("s3",endpoint_url="https://"+account+".r2.cloudflarestorage.com",region_name="auto",aws_access_key_id=access,aws_secret_access_key=secret,config=Config(signature_version="s3v4",s3={"addressing_style":"path"},connect_timeout=15,read_timeout=45,retries={"total_max_attempts":2},request_checksum_calculation="when_required",response_checksum_validation="when_required"))
    upload(client,BUCKETS[env],items)
    require(check_config(account,pages,resources)==before,"Configuration changed during transfer; investigate")
    print("PASS: approved six-master package transferred and verified; release flag still disabled.")
if __name__=="__main__":
    try: main()
    except ValueError as exc: sys.exit("BLOCKED: "+str(exc))
    except Exception: sys.exit("BLOCKED: package transfer failed; reconcile any partial writes before retry")
