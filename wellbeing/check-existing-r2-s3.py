"""Read-only S3 compatibility check using existing R2-capable API token. Never print credentials."""
import hashlib
import json
import os
import re
import sys
import urllib.request
import urllib.error
from importlib import import_module

guard=import_module("upload-approved-six")
KEY="drafts/seren/2026-12-03/breathe-01/f6aa475ecf7dd18c996110a41bda965b52c8e93f3c2a7f2eae8f0e3dee30a9f6.mp3"
def derive(account,token):
    opener=urllib.request.build_opener(guard.NoRedirect())
    for path in ("/accounts/"+account+"/tokens/verify","/user/tokens/verify"):
        req=urllib.request.Request("https://api.cloudflare.com/client/v4"+path,headers={"Authorization":"Bearer "+token,"User-Agent":"KINDELORA-QA/1.0"})
        try:
            with opener.open(req,timeout=20) as r: payload=json.load(r)
        except urllib.error.HTTPError as exc:
            if exc.code in (400,401,403,404): continue
            raise
        result=payload.get("result") or {}
        if payload.get("success") is True and result.get("status")=="active" and re.fullmatch(r"[a-fA-F0-9]{32}",result.get("id","")):
            return result["id"],hashlib.sha256(token.encode()).hexdigest()
    raise ValueError("Existing token verification unavailable")
def main():
    account=os.environ.get("CF_ACCOUNT") or os.environ.get("CF_ACCOUNT_VAR","")
    pages=os.environ.get("PAGES_TOKEN","")
    resources=os.environ.get("RESOURCE_TOKEN","")
    guard.require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and pages and resources,"Existing credentials unavailable")
    before=guard.check_config(account,pages,resources)
    access,secret=derive(account,resources)
    import boto3
    from botocore.config import Config
    client=boto3.client("s3",endpoint_url="https://"+account+".r2.cloudflarestorage.com",region_name="auto",aws_access_key_id=access,aws_secret_access_key=secret,config=Config(signature_version="s3v4",s3={"addressing_style":"path"},connect_timeout=15,read_timeout=30,retries={"total_max_attempts":2},request_checksum_calculation="when_required",response_checksum_validation="when_required"))
    obj=client.get_object(Bucket=guard.BUCKETS["preview"],Key=KEY)
    try: raw=obj["Body"].read(8_000_001)
    finally: obj["Body"].close()
    guard.require(0<len(raw)<8_000_001 and hashlib.sha256(raw).hexdigest()==KEY.rsplit("/",1)[1][:-4],"Existing private draft mismatch")
    guard.require(guard.check_config(account,pages,resources)==before,"Configuration changed during verification")
    print("PASS: existing token supports S3 private Preview read and exact checksum; both release flags inactive. No writes or credentials emitted.")
    print("NOTE: write permission and conditional metadata upload remain untested.")
if __name__=="__main__":
    try: main()
    except Exception: sys.exit("BLOCKED: existing token S3 read compatibility not verified; no credentials printed or writes attempted")
