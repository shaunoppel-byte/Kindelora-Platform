"""One-time guarded retirement of failed run 47271130344's synthetic Preview."""
import json
import datetime as dt
import urllib.error
import os
import re
import sys
import urllib.request
from importlib import import_module

guard=import_module("upload-approved-six")
retirement=import_module("retire-synthetic-preview")
smoke=import_module("live-synthetic-preview")
def main():
    account=os.environ.get("CF_ACCOUNT") or os.environ.get("CF_ACCOUNT_VAR","")
    pages=os.environ.get("PAGES_TOKEN","")
    resources=os.environ.get("RESOURCE_TOKEN","")
    guard.require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and pages and resources,"Existing credentials unavailable")
    base="https://api.cloudflare.com/client/v4/accounts/"+account
    opener=urllib.request.build_opener(guard.NoRedirect())
    def api(path,token,method="GET",data=None,ctype="application/json"):
        if isinstance(data,dict): data=json.dumps(data).encode()
        req=urllib.request.Request(base+path,data=data,method=method,headers={"Authorization":"Bearer "+token,"Content-Type":ctype,"User-Agent":"KINDELORA-QA/1.0"})
        with opener.open(req,timeout=30) as r: payload=json.load(r)
        guard.require(payload.get("success") is True,"Cloudflare API unsuccessful")
        return payload["result"]
    cfg=guard.check_config(account,pages,resources)
    target=cfg["preview"]["d1_databases"]["DB"]["id"]
    smoke.validate(cfg,target)
    def query(sql):
        r=api("/d1/database/"+target+"/query",resources,"POST",{"sql":sql,"params":[]})
        guard.require(len(r)==1 and r[0].get("success"),"D1 inspection failed")
        return r[0].get("results") or []
    tables={r["name"] for r in query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'")}
    guard.require(tables==smoke.EXPECTED_TABLES and all(query("SELECT COUNT(*) AS n FROM "+t)[0]["n"]==0 for t in sorted(tables)),"Preview D1 not empty")
    access,secret=import_module("check-existing-r2-s3").derive(account,resources)
    import boto3
    from botocore.config import Config
    client=boto3.client("s3",endpoint_url="https://"+account+".r2.cloudflarestorage.com",region_name="auto",aws_access_key_id=access,aws_secret_access_key=secret,config=Config(signature_version="s3v4",s3={"addressing_style":"path"},connect_timeout=15,read_timeout=30,retries={"total_max_attempts":2},request_checksum_calculation="when_required",response_checksum_validation="when_required"))
    listing=client.list_objects_v2(Bucket=smoke.NAME,Prefix="approved/",MaxKeys=1)
    guard.require(not listing.get("Contents") and not listing.get("IsTruncated"),"Preview approved namespace not empty")
    print("PASS: prior synthetic D1/R2 cleanup confirmed; both release flags inactive")
    # Only the known failed run's creation window and exact dedicated branch/commit.
    # Use small documented pagination rather than requiring the entire inventory
    # to fit a single page. Only the exact branch/commit and failed-run window qualify.
    start=dt.datetime.fromisoformat("2026-12-04T05:05:07+00:00")
    end=dt.datetime.fromisoformat("2026-12-04T05:05:41+00:00")
    matches={}
    seen=set()
    for page in range(1,21):
        deps=api(retirement.PROJECT+"/deployments?env=preview&per_page=25&page="+str(page),pages)
        guard.require(isinstance(deps,list) and len(deps)<=25,"Unexpected deployment page")
        ids={d.get("id") for d in deps}
        guard.require(len(ids)==len(deps) and not seen.intersection(ids),"Repeated deployment page")
        seen.update(ids)
        for d in deps:
            if not retirement.owned(d): continue
            stamp=dt.datetime.fromisoformat(d["created_on"].replace("Z","+00:00"))
            print("Dedicated QA branch deployment created:",stamp.isoformat(),"; in failed-run window:",start<=stamp<end)
            if start<=stamp<end: matches[d["id"]]=d
        if len(deps)<25: break
    else: raise ValueError("Bounded deployment inventory incomplete")
    print("Deployment inventory checked:",len(seen),"; exact failed-run matches:",len(matches))
    guard.require(len(matches)==1,"Exact failed-run deployment not uniquely identified; no deletion attempted")
    matches=list(matches.values())
    retirement.retire(api,opener,base,pages,matches[0]["id"],cfg)
    guard.require(guard.check_config(account,pages,resources)==cfg,"Configuration changed")
    print("PASS: failed run 47271130344 cleanup reconciled; no customer content approved, no production changes")
if __name__=="__main__":
    try: main()
    except urllib.error.HTTPError as exc:
        # Only numeric status/code, never response bodies or headers.
        try:
            errors=json.loads(exc.read(65536)).get("errors",[])
            codes=[e["code"] for e in errors if isinstance(e.get("code"),int)]
        except Exception: codes=[]
        sys.exit("BLOCKED: Cloudflare HTTP "+str(exc.code)+" API codes "+str(codes))
    except ValueError as exc: sys.exit("BLOCKED: "+str(exc))
    except Exception as exc: sys.exit("BLOCKED: recovery exception type "+type(exc).__name__)
