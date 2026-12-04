"""Recover only the failed approved Preview run 47290205275. No media or identity writes."""
import json
import hashlib
import datetime as dt
import urllib.error
import os
import re
import sys
import urllib.request
from importlib import import_module

guard=import_module("upload-approved-six")
retirement=import_module("retire-synthetic-preview")
smoke=import_module("live-approved-preview")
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
    # Exact stored package from successful transfer run 47279904893.
    pins={"audio/breathe-01.mp3":"f6aa475ecf7dd18c996110a41bda965b52c8e93f3c2a7f2eae8f0e3dee30a9f6","sessions/breathe-01.json":"5bff39e4cb96221ceb07e29565a3900fe764538e08a052e9b77a39c6d873a646","audio/reset-01.mp3":"9778bb43503ebe0760bc195a017e340b41244753712ae61d521c7e99c6184620","sessions/reset-01.json":"e6e4865f902464c1d69af4939a7a83a617683383f80783061938efd67c22f421","audio/sleep-01.mp3":"0967a5d161196332d422da7ade180204c7297e4aed59c7e0b204e781b620919e","sessions/sleep-01.json":"602e4a35c237eb722961da401545c396d8923c924285bd39ad6b6e11f752cefe","audio/meditate-01.mp3":"58ec4c4866ed0826fc9aa25f89c7c774adf62f967da1efb4fd216d4a84f0a729","sessions/meditate-01.json":"12f62e02366d02370368a1fcc329323444a78a537bffbf51b22b2edc4d5ed37c","audio/daily-calm-01.mp3":"120c0a1940e91290a45518beeae0524f2a32a1b569de1579d541f097e792ea70","sessions/daily-calm-01.json":"e246c302cc62bb875be5c410103b5357d9a9fed6764aa8e229cedf1d80d672ed","audio/soundscapes-01.mp3":"acb01230839cf3b452a13ac746fd684b2acb8b3ab05e753d300fdcf42f8f0525","sessions/soundscapes-01.json":"b9b1e479e28a523fd75a5624b51417ad91f447358d4a49dfee078bbb3857e344","catalogue.json":"c3d2d333ff2955738c8473f890081328abbe3b1adb27cd3fd31efde973406dbf"}
    def verify_package():
        listing=client.list_objects_v2(Bucket=smoke.NAME,Prefix="approved/",MaxKeys=100)
        guard.require(not listing.get("IsTruncated") and {x["Key"] for x in listing.get("Contents",[])}=={"approved/"+k for k in pins},"Approved Preview inventory mismatch")
        for key,digest in pins.items():
            obj=client.get_object(Bucket=smoke.NAME,Key="approved/"+key)
            try: raw=obj["Body"].read(8_000_001)
            finally: obj["Body"].close()
            audio=key.endswith(".mp3")
            guard.require(0<len(raw)<=8_000_000 and hashlib.sha256(raw).hexdigest()==digest,"Exact Preview object digest mismatch")
            guard.require(obj.get("ContentType")==("audio/mpeg" if audio else "application/json") and obj.get("Metadata",{})==({"approved":"true","commercialrightsverified":"true"} if audio else {}),"Approved Preview object metadata mismatch")
    verify_package()
    print("PASS: prior test identities removed; exact 13 approved private objects retained; both flags inactive")
    # Exact failed installed-App step window from run 47290205275. Identify
    # one active ad hoc snapshot and its later disabled replacement; never guess IDs.
    start=dt.datetime.fromisoformat("2026-12-04T07:35:12+00:00")
    end=dt.datetime.fromisoformat("2026-12-04T07:41:56+00:00")
    replacement_start=dt.datetime.fromisoformat("2026-12-04T07:35:12+00:00")
    replacement_end=dt.datetime.fromisoformat("2026-12-04T07:41:56+00:00")
    release=smoke.RELEASE
    def stamp(d): return dt.datetime.fromisoformat(d["created_on"].replace("Z","+00:00"))
    def active(d): return (d.get("env_vars") or {}).get(release)=={"type":"plain_text","value":"true"}
    def disabled(d): return smoke.disabled(d.get("env_vars") or {},release)
    matches={}
    replacements={}
    seen=set()
    last=None
    for page in range(1,21):
        deps=api(retirement.PROJECT+"/deployments?env=preview&per_page=25&page="+str(page),pages)
        guard.require(isinstance(deps,list) and len(deps)<=25,"Unexpected deployment page")
        ids={d.get("id") for d in deps}
        guard.require(len(ids)==len(deps) and not seen.intersection(ids),"Repeated deployment page")
        seen.update(ids)
        for d in deps:
            t=stamp(d)
            guard.require(last is None or t<=last,"Deployment inventory not in descending creation order")
            last=t
            if retirement.owned(d) and d.get("deployment_trigger",{}).get("type")=="ad_hoc":
                if start<=t<end and active(d): matches[d["id"]]=d
                if replacement_start<=t<replacement_end and disabled(d): replacements[d["id"]]=d
        if not deps or len(deps)<25 or last<start: break
    else: raise ValueError("Bounded relevant deployment inventory incomplete")
    print("Exact active test snapshots:",len(matches),"; disabled replacement candidates:",len(replacements))
    guard.require(len(matches)==1 and len(replacements)<=1,"Deployment identity ambiguous; no deletion attempted")
    old=next(iter(matches.values()))
    confirmed=api(retirement.PROJECT+"/deployments/"+old["id"],pages)
    guard.require(retirement.owned(confirmed) and confirmed["id"]==old["id"] and stamp(confirmed)==stamp(old) and active(confirmed),"Active snapshot readback mismatch")
    rid=None
    if replacements:
        candidate=next(iter(replacements.values()))
        guard.require(stamp(candidate)>stamp(confirmed),"Replacement not newer than active snapshot")
        replacement=api(retirement.PROJECT+"/deployments/"+candidate["id"],pages)
        guard.require(retirement.owned(replacement) and replacement["id"]==candidate["id"] and stamp(replacement)==stamp(candidate) and disabled(replacement),"Replacement readback mismatch")
        stage=(replacement.get("latest_stage") or {}).get("status")
        if stage not in ("failure","canceled","cancelled","skipped"): rid=replacement["id"]
        else: print("Prior replacement build unsuccessful; requesting one guarded disabled replacement")
    retirement.retire(api,opener,base,pages,confirmed["id"],cfg,replacement_id=rid)
    guard.require(guard.check_config(account,pages,resources)==cfg,"Configuration changed")
    verify_package()
    guard.require(all(query("SELECT COUNT(*) AS n FROM "+t)[0]["n"]==0 for t in sorted(tables)),"Preview D1 not empty")
    print("PASS: installed run 47290205275 retirement reconciled; exact private six-master package retained; production unchanged")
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
