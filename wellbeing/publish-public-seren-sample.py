"""Publish one explicitly approved complimentary copy; never change premium objects, catalogue or flags."""
import hashlib, importlib, json, os, re, subprocess, sys, tempfile, urllib.request, urllib.error
from pathlib import Path
from additive_catalogue_transport import read_snapshot, require
BUCKET="kindelora-wellbeing-production"
SOURCE="approved/audio/daily-calm-01.mp3"
TARGET="public-samples/one-kind-moment-v1.mp3"
DIGEST="120c0a1940e91290a45518beeae0524f2a32a1b569de1579d541f097e792ea70"
META={"approved":"true","commercialrightsverified":"true","publicsample":"true"}
CONFIRM="ONE_KIND_MOMENT_PUBLIC_RELEASE_FREE_HEADROOM_VERIFIED"
ORIGIN="https://kindelora.pages.dev"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def check_source(obj):
    require(obj.content_type=="audio/mpeg" and obj.metadata.get("approved")=="true" and obj.metadata.get("commercialrightsverified")=="true" and hashlib.sha256(obj.raw).hexdigest()==DIGEST,"Master identity or rights mismatch")
def verify_copy(obj,raw):
    require(obj.raw==raw and obj.content_type=="audio/mpeg" and obj.metadata==META,"Public copy mismatch")
def publish(client,source):
    from botocore.exceptions import ClientError
    check_source(source)
    try: current=read_snapshot(client,BUCKET,TARGET,8_000_000)
    except ClientError as error:
        if error.response.get("ResponseMetadata",{}).get("HTTPStatusCode")!=404: raise
        client.put_object(Bucket=BUCKET,Key=TARGET,Body=source.raw,ContentType="audio/mpeg",Metadata=META,IfNoneMatch="*")
        current=read_snapshot(client,BUCKET,TARGET,8_000_000)
    verify_copy(current,source.raw)
    return current
PHASE="initialization"
def phase(label):
    global PHASE
    PHASE=label
    print("STAGE:",label,flush=True)
def main(inspect=False):
    phase("authorization")
    require(inspect or os.environ.get("CONFIRM")==CONFIRM,"Explicit public release and remaining free-tier headroom confirmation required")
    require(os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform","Unexpected workflow source")
    account=os.environ.get("CF_ACCOUNT","");pages=os.environ.get("PAGES_TOKEN","");resources=os.environ.get("RESOURCE_TOKEN","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and pages and resources,"Scoped credentials unavailable")
    opener=urllib.request.build_opener(NoRedirect())
    def api(path,token):
        req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+path,headers={"Authorization":"Bearer "+token})
        with opener.open(req,timeout=20) as r: d=json.load(r)
        require(d.get("success") is True,"Provider read failed")
        return d["result"]
    def project():
        phase("Pages project identity")
        p=api("/pages/projects/kindelora",pages);cfg=p["deployment_configs"];prod=cfg["production"];prev=cfg["preview"]
        require(p.get("production_branch")=="main" and prod["r2_buckets"]["WELLBEING_PRIVATE"]["name"]==BUCKET and prev["r2_buckets"]["WELLBEING_PRIVATE"]["name"]!=BUCKET and prod["d1_databases"]["DB"]["id"]!=prev["d1_databases"]["DB"]["id"],"Binding isolation failed")
        dep=p.get("canonical_deployment") or {};md=(dep.get("deployment_trigger") or {}).get("metadata") or {}
        phase("production deployment identity")
        match=md.get("commit_hash")==os.environ.get("GITHUB_SHA")
        print("Exact workflow revision deployed:",match,flush=True)
        require(dep.get("environment")=="production" and (inspect or match) and (dep.get("latest_stage") or {}).get("status")=="success","Exact main production deployment not verified")
        phase("private bucket configuration")
        path="/r2/buckets/"+BUCKET
        require(api(path,resources).get("storage_class")=="Standard" and api(path+"/domains/managed",resources).get("enabled") is False and api(path+"/domains/custom",resources).get("domains")==[],"Bucket privacy or class failed")
        return cfg,dep["id"]
    before=project()
    import boto3
    from botocore.config import Config
    phase("existing scoped R2 token verification")
    access,secret=importlib.import_module("check-existing-r2-s3").derive(account,resources)
    client=boto3.client("s3",endpoint_url="https://"+account+".r2.cloudflarestorage.com",region_name="auto",aws_access_key_id=access,aws_secret_access_key=secret,config=Config(signature_version="s3v4",s3={"addressing_style":"path"},connect_timeout=15,read_timeout=30,retries={"total_max_attempts":1},request_checksum_calculation="when_required",response_checksum_validation="when_required"))
    phase("exact approved master read")
    source=read_snapshot(client,BUCKET,SOURCE,8_000_000)
    phase("exact master hash and rights validation")
    check_source(source)
    phase("full decode and duration verification")
    with tempfile.TemporaryDirectory() as tmp:
        file=Path(tmp)/"sample.mp3";file.write_bytes(source.raw)
        subprocess.run(["ffmpeg","-v","error","-xerror","-i",str(file),"-f","null","-"],check=True,timeout=90)
        duration=float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","default=nw=1:nk=1",str(file)],timeout=20))
        require(119<=duration<=122,"Unexpected recording duration")
    require(project()==before,"Configuration changed before publication")
    phase("dedicated sample existence and integrity")
    from botocore.exceptions import ClientError
    try: existing=read_snapshot(client,BUCKET,TARGET,8_000_000)
    except ClientError as error:
        if error.response.get("ResponseMetadata",{}).get("HTTPStatusCode")!=404: raise
        existing=None
    if existing is not None: verify_copy(existing,source.raw)
    print("Dedicated sample already present:",existing is not None,flush=True)
    if inspect:
        if existing is not None:
            verify_public(opener,source)
        else:
            print("Public sample not staged; no delivery verification attempted",flush=True)
        print("PASS: read-only publication preflight; no object writes, no release authorization inferred",flush=True)
        return
    phase("conditional sample publication")
    publish(client,source)
    phase("source and configuration preservation")
    require(read_snapshot(client,BUCKET,SOURCE,8_000_000)==source and project()==before,"Source or configuration changed")
    verify_public(opener,source)

def verify_public(opener,source):
    url=ORIGIN+"/api/public/seren-sample"
    for method,headers,status in (("HEAD",{},200),("GET",{},200),("GET",{"Range":"bytes=0-63"},206)):
        phase("public "+method+(" range" if headers else "")+" verification")
        with opener.open(urllib.request.Request(url,method=method,headers={"User-Agent":"KINDELORA-QA/1.0 (+https://kindelora.pages.dev)",**headers}),timeout=30) as resp:
            require(resp.status==status and resp.headers.get_content_type()=="audio/mpeg","Public response invalid")
            raw=resp.read(8_000_001)
            require(raw==(b"" if method=="HEAD" else source.raw if status==200 else source.raw[:64]),"Public byte verification failed")
    print("PASS: exact public sample HEAD, GET and range; browser and installed app QA separate",flush=True)
if __name__=="__main__":
    try:
        require(sys.argv[1:] in ([],["--inspect"]),"Invalid execution mode")
        main(inspect=sys.argv[1:]==["--inspect"])
    except Exception as exc:
        # Never log exception bodies, request URLs, headers, credentials or provider payloads.
        status=getattr(exc,"code",None)
        if not isinstance(status,int):
            response=getattr(exc,"response",None)
            status=response.get("ResponseMetadata",{}).get("HTTPStatusCode") if isinstance(response,dict) else None
        suffix=" HTTP "+str(status) if type(status) is int and 100<=status<=599 else ""
        sys.exit("BLOCKED at "+PHASE+" ("+type(exc).__name__+")"+suffix+"; reconcile sample before retry; no automatic deletion")
