"""Publish one explicitly accepted, exact retained Monday draft; no auth or config changes."""
import importlib,json,os,re,sys,urllib.request,urllib.error
from botocore.exceptions import ClientError
draft=importlib.import_module("stage-private-monday-candidate")
BUCKET,EDITION,SOURCE=draft.BUCKET,draft.EDITION,draft.SOURCE
AUDIO="245177c1c9b26f89bffd69952a98415161f3d3e666889befa531d2fbded23dbe"
DRAFT="drafts/monday/"+EDITION+"/"+AUDIO+".mp3"
TEXT="editions/"+EDITION+".json"
TARGET="editions/"+EDITION+".mp3"
CONFIRM="APPROVE_EXACT_SEREN_NARRATION_RIGHTS_AND_FREE_HEADROOM"
require=draft.require
def validate(source,obj):
    raw,ctype,meta=obj
    require(draft.sha(source)==SOURCE and len(raw)==1546029 and draft.sha(raw)==AUDIO,"Retained edition or audio changed")
    require(ctype=="audio/mpeg" and meta=={"candidate":"true","published":"false","sourcesha256":SOURCE,"sha256":AUDIO},"Draft metadata mismatch")
    return raw
def absent(client):
    try: client.head_object(Bucket=BUCKET,Key=TARGET)
    except ClientError as error:
        require(error.response.get("ResponseMetadata",{}).get("HTTPStatusCode")==404,"Published state unavailable")
        return
    raise ValueError("Existing published audio; no overwrite")
def release(client,check):
    source=draft.read(client,TEXT,32768)[0]
    audio=validate(source,draft.read(client,DRAFT,12_000_000))
    absent(client)
    check()
    meta={"candidate":"false","published":"true","sourcesha256":SOURCE,"sha256":AUDIO}
    result=client.put_object(Bucket=BUCKET,Key=TARGET,Body=audio,ContentType="audio/mpeg",Metadata=meta,IfNoneMatch="*")
    etag=result.get("ETag","")
    require(re.fullmatch(r'"[a-fA-F0-9]{32}"',etag),"Uncertain publication ETag; reconcile before retry")
    try:
        require(draft.read(client,TARGET,12_000_000)==(audio,"audio/mpeg",meta),"Published bytes mismatch")
        require(draft.read(client,TEXT,32768)[0]==source,"Published text changed")
        require(validate(source,draft.read(client,DRAFT,12_000_000))==audio,"Retained draft changed")
        check()
    except BaseException:
        # Never delete a concurrent replacement, never fall back to unconditional delete.
        current=client.head_object(Bucket=BUCKET,Key=TARGET)
        require(current.get("ETag")==etag and current.get("Metadata")==meta,"Publication changed; manual reconciliation required")
        client.delete_object(Bucket=BUCKET,Key=TARGET,IfMatch=etag)
        absent(client)
        raise
def main():
    require(os.environ.get("CONFIRM")==CONFIRM and os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform","Explicit exact narration acceptance, rights and current capacity confirmation required")
    account=os.environ.get("CF_ACCOUNT","");resource=os.environ.get("RESOURCE_TOKEN","");pages=os.environ.get("PAGES_TOKEN","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and resource and pages,"Existing credentials unavailable")
    helper=importlib.import_module("check-existing-r2-s3")
    opener=urllib.request.build_opener(helper.guard.NoRedirect())
    def api(path,token):
        req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+path,headers={"Authorization":"Bearer "+token})
        with opener.open(req,timeout=20) as response: d=json.load(response)
        require(d.get("success") is True,"Metadata unavailable")
        return d["result"]
    def configuration():
        p=api("/pages/projects/kindelora",pages)
        cfg=p["deployment_configs"];prod=cfg["production"];prev=cfg["preview"]
        require((prod.get("r2_buckets") or {}).get("PRIVATE_MONDAY_MEDIA",{}).get("name")==BUCKET and all(v.get("name")!=BUCKET for v in (prev.get("r2_buckets") or {}).values()),"Private binding mismatch")
        dep=p.get("canonical_deployment") or {};metadata=(dep.get("deployment_trigger") or {}).get("metadata") or {}
        require(p.get("production_branch")=="main" and dep.get("environment")=="production" and metadata.get("commit_hash")==os.environ.get("GITHUB_SHA") and (dep.get("latest_stage") or {}).get("status")=="success","Exact current main deployment not verified")
        path="/r2/buckets/"+BUCKET
        require(api(path,resource).get("storage_class")=="Standard" and api(path+"/domains/managed",resource).get("enabled") is False and api(path+"/domains/custom",resource).get("domains")==[],"Bucket privacy not verified")
        return cfg,dep["id"]
    before=configuration()
    def check():
        require(configuration()==before,"Production config or deployment changed")
        for method in ("GET","HEAD"):
            req=urllib.request.Request("https://kindelora.pages.dev/api/member/monday/"+EDITION+"?format=audio",method=method,headers={"Cache-Control":"no-cache","Range":"bytes=0-1023","User-Agent":"KINDELORA-QA/1.0"})
            try:
                with opener.open(req,timeout=20): raise ValueError("Guest audio unexpectedly accessible")
            except urllib.error.HTTPError as error:
                require(error.code==401 and "no-store" in error.headers.get("Cache-Control",""),"Guest denial not verified")
    access,secret=helper.derive(account,resource)
    import boto3
    from botocore.config import Config
    client=boto3.client("s3",endpoint_url="https://"+account+".r2.cloudflarestorage.com",region_name="auto",aws_access_key_id=access,aws_secret_access_key=secret,config=Config(signature_version="s3v4",s3={"addressing_style":"path"},connect_timeout=15,read_timeout=30,retries={"total_max_attempts":1},request_checksum_calculation="when_required",response_checksum_validation="when_required"))
    release(client,check)
    print("PASS: exact accepted Monday MP3 published and read back; guest GET/HEAD denied; private draft and text preserved; no auth, configuration or billing changes; authenticated and installed-app QA outstanding")
if __name__=="__main__":
    try: main()
    except Exception: sys.exit("BLOCKED: narration release incomplete; verify exact published key and conditional rollback before retry; no private data emitted")
