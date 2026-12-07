"""Stage exact browser-tested Monday draft outside published editions; never overwrite."""
import hashlib
import importlib
import json
import os
import pathlib
import re
import sys
import urllib.request
from botocore.exceptions import ClientError
BUCKET="kindelora-monday-private"
EDITION="mm-2026-12-07"
CONFIRM="MONDAY_PRIVATE_DRAFT_ONLY_FREE_HEADROOM_VERIFIED"
SOURCE="a0d88a5b80b8e5daac858ac66ea03c4f6ac6852415f36ceaefd0be61e158ce1e"
MODEL={"repo":"hexgrad/Kokoro-82M","revision":"f3ff3571791e39611d31c381e3a41a3af07b4987","modelCardLicense":"Apache-2.0","files":{"README.md":"91dcabced89db6f109b8786642f50402d3ee87450e8189589b6f85520e7f4d78","config.json":"5abb01e2403b072bf03d04fde160443e209d7a0dad49a423be15196b9b43c17f","kokoro-v1_0.pth":"496dba118d1a58f5f3db2efc88dbdc216e0483fc89fe6e47ee1f2c53f18ad1e4","voices/af_heart.pt":"0ab5709b8ffab19bfd849cd11d98f75b60af7733253ad0d67b12382a102cb4ff"}}
def require(ok,msg):
    if not ok: raise ValueError(msg)
def sha(raw): return hashlib.sha256(raw).hexdigest()
def validate(source,audio,evidence,playback,transcript):
    require(sha(source)==SOURCE==evidence.get("sourceSHA256"),"Edition changed")
    digest=sha(audio)
    require(evidence.get("edition")==EDITION and evidence.get("audioSHA256")==digest and evidence.get("bytes")==len(audio) and 0<len(audio)<=12_000_000,"Candidate mismatch")
    require(evidence.get("model")==MODEL and evidence.get("voice")=="af_heart" and evidence.get("speed")==0.75,"Exact reviewed model changed")
    require(evidence.get("fullDecodeVerified") is True and evidence.get("published") is False,"Candidate gate failed")
    require(playback.get("sourceSHA256")==SOURCE and playback.get("audioSHA256")==digest,"Playback candidate mismatch")
    rows=playback.get("results")
    require(isinstance(rows,list) and len(rows)==2,"Playback evidence incomplete")
    require([r.get("viewport") for r in rows]==[{"width":1280,"height":800},{"width":390,"height":844}] and all(all(r.get(k) is True for k in ("nativeBrowserPlayback","threeSeekChecks","pauseVerified")) for r in rows),"Playback gate failed")
    require(playback.get("productionVerified") is False and playback.get("installedAppVerified") is False,"Unexpected acceptance scope")
    require(transcript.get("sourceSHA256")==SOURCE and transcript.get("audioSHA256")==digest and transcript.get("modelSHA256")=="25a8566e1d0c1e2231d1c762132cd20e0f96a85d16145c3a00adf5d1ac670ead","Transcript proof mismatch")
    n,errors=transcript.get("referenceWords"),transcript.get("wordErrors")
    require(type(n) is int and 20<=n<=3000 and type(errors) is int and errors>=0 and errors/n<=0.12 and transcript.get("passed") is True and transcript.get("automatedComparisonOnly") is True,"Independent transcript gate failed")
    return "drafts/monday/"+EDITION+"/"+digest+".mp3"
def read(client,key,limit):
    obj=client.get_object(Bucket=BUCKET,Key=key)
    try: raw=obj["Body"].read(limit+1)
    finally: obj["Body"].close()
    require(len(raw)<=limit,"Object exceeds bounds")
    return raw,obj.get("ContentType"),obj.get("Metadata",{})
def stage(client,key,audio):
    require(re.fullmatch(r"drafts/monday/mm-2026-12-07/[a-f0-9]{64}\.mp3",key) and key.endswith(sha(audio)+".mp3"),"Unexpected staging key")
    meta={"candidate":"true","published":"false","sourcesha256":SOURCE,"sha256":sha(audio)}
    expected=(audio,"audio/mpeg",meta)
    try: found=read(client,key,12_000_000)
    except ClientError as exc:
        require(exc.response.get("ResponseMetadata",{}).get("HTTPStatusCode")==404,"Existing draft check failed")
        client.put_object(Bucket=BUCKET,Key=key,Body=audio,ContentType="audio/mpeg",Metadata=meta,IfNoneMatch="*")
    else: require(found==expected,"Existing draft conflict")
    require(read(client,key,12_000_000)==expected,"Private draft readback mismatch")
def main():
    require(os.environ.get("CONFIRM")==CONFIRM and os.environ.get("GITHUB_REF")=="refs/heads/main" and os.environ.get("GITHUB_REPOSITORY")=="shaunoppel-byte/Kindelora-Platform","Explicit private draft capacity authorization required")
    root=pathlib.Path(os.environ["RUNNER_TEMP"])/"monday-seren-private"
    source=(root/"edition.json").read_bytes()
    audio=(root/"candidate.mp3").read_bytes()
    evidence=json.loads((root/"candidate-evidence.json").read_text())
    playback=json.loads((root/"browser-evidence.json").read_text())
    transcript=json.loads((root/"transcript-evidence.json").read_text())
    key=validate(source,audio,evidence,playback,transcript)
    account=os.environ.get("CF_ACCOUNT","");resource=os.environ.get("RESOURCE_TOKEN","");pages=os.environ.get("PAGES_TOKEN","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and resource and pages,"Existing credentials unavailable")
    helper=importlib.import_module("check-existing-r2-s3")
    opener=urllib.request.build_opener(helper.guard.NoRedirect())
    def api(path,token):
        req=urllib.request.Request("https://api.cloudflare.com/client/v4/accounts/"+account+path,headers={"Authorization":"Bearer "+token})
        with opener.open(req,timeout=20) as response: d=json.load(response)
        require(d.get("success") is True,"Metadata unavailable")
        return d["result"]
    def config():
        cfg=api("/pages/projects/kindelora",pages)["deployment_configs"]
        production=cfg["production"].get("r2_buckets") or {};preview=cfg["preview"].get("r2_buckets") or {}
        require(production.get("PRIVATE_MONDAY_MEDIA",{}).get("name")==BUCKET and all(v.get("name")!=BUCKET for v in preview.values()),"Private binding mismatch")
        path="/r2/buckets/"+BUCKET
        require(api(path,resource).get("storage_class")=="Standard" and api(path+"/domains/managed",resource).get("enabled") is False and api(path+"/domains/custom",resource).get("domains")==[],"Bucket privacy not verified")
        return cfg
    before=config()
    access,secret=helper.derive(account,resource)
    import boto3
    from botocore.config import Config
    client=boto3.client("s3",endpoint_url="https://"+account+".r2.cloudflarestorage.com",region_name="auto",aws_access_key_id=access,aws_secret_access_key=secret,config=Config(signature_version="s3v4",s3={"addressing_style":"path"},connect_timeout=15,read_timeout=30,retries={"total_max_attempts":1},request_checksum_calculation="when_required",response_checksum_validation="when_required"))
    textkey="editions/"+EDITION+".json"
    require(read(client,textkey,32768)[0]==source,"Published text changed")
    def published_audio():
        try: return client.head_object(Bucket=BUCKET,Key="editions/"+EDITION+".mp3").get("ETag")
        except ClientError as exc:
            require(exc.response.get("ResponseMetadata",{}).get("HTTPStatusCode")==404,"Publication state unavailable")
            return None
    existing=published_audio()
    require(existing is None,"Published narration already exists; stop")
    stage(client,key,audio)
    require(read(client,textkey,32768)[0]==source and published_audio() is None and config()==before,"Publication state or configuration changed")
    print("PASS: verified exact private unlisted draft readback; "+key+"; no edition publication, no configuration changes")
if __name__=="__main__":
    try: main()
    except Exception: sys.exit("BLOCKED: private draft stage not verified; reconcile exact draft key before retry; no private text or credentials emitted")
