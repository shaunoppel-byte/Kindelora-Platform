"""Transfer only pinned, technically checked draft narration into isolated private Preview R2."""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import sys
import urllib.error
import urllib.request

SOURCES = {
    "breathe-01": (120, "feb91a2651e6d42d88b2927bc1462f45d42ff2ea0649caadded250af84e9cc53"),
    "reset-01": (120, "b1030b7792e85a3bae3dc2cd56d5b45cbcd51dcf3970003a0d30c1a35cff8111"),
    "sleep-01": (300, "a62a962023db4935512f1efb9aab654201d75214d2a7609b445c3738420e4db2"),
}
BUCKET = "kindelora-wellbeing-preview"
PREFIX = "drafts/seren/2026-12-03/"
def require(condition, message):
    if not condition:
        raise ValueError(message)

def prepare(root, dest):
    dest.mkdir(exist_ok=False)
    prepared=[]
    for sid,(duration,digest) in SOURCES.items():
        source=root/(sid+".wav")
        require(source.is_file() and not source.is_symlink(), "Pinned source missing")
        require(hashlib.sha256(source.read_bytes()).hexdigest()==digest, "Source checksum mismatch")
        output=dest/(sid+".mp3")
        graph=("[0:a]volume=-2dB[voice];[1:a]highpass=f=100,lowpass=f=1100,"
               "volume=0.12,afade=t=in:st=0:d=2,afade=t=out:st="+str(duration-4)+
               ":d=4[bed];[voice][bed]amix=inputs=2:duration=first:normalize=0[out]")
        subprocess.run(["ffmpeg","-v","error","-i",str(source),"-f","lavfi","-i",
            "anoisesrc=color=pink:amplitude=0.18:sample_rate=24000:duration="+str(duration)+":seed=20261203",
            "-filter_complex",graph,"-map","[out]","-c:a","libmp3lame","-b:a","96k",str(output)],check=True,timeout=120)
        subprocess.run(["ffmpeg","-v","error","-xerror","-i",str(output),"-f","null","-"],check=True,timeout=120)
        probe=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_entries",
            "format=duration:stream=codec_name,codec_type","-of","json",str(output)],timeout=30))
        require(len(probe["streams"])==1 and probe["streams"][0]["codec_name"]=="mp3"
            and abs(float(probe["format"]["duration"])-duration)<0.5, "Draft duration or format mismatch")
        raw=output.read_bytes()
        require(0<len(raw)<4_000_000,"Draft size outside bound")
        prepared.append((sid,raw,hashlib.sha256(raw).hexdigest()))
    require(sum(len(raw) for _,raw,_ in prepared)<8_000_000,"Batch size exceeds bound")
    return prepared

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None

def transfer(prepared, prefix=PREFIX):
    require(prefix in (PREFIX, "drafts/nature/2026-12-03/"), "Unexpected draft prefix")
    require(0<len(prepared)<=3 and sum(len(raw) for _,raw,_ in prepared)<8_000_000,"Batch size exceeds bound")
    require(os.environ.get("CONFIRM")=="PRIVATE_DRAFT_ONLY_FREE_HEADROOM_VERIFIED","Confirmation missing")
    account=os.environ.get("CF_ACCOUNT") or os.environ.get("CF_ACCOUNT_VAR","")
    pages=os.environ.get("PAGES_TOKEN","")
    resources=os.environ.get("RESOURCE_TOKEN","")
    require(re.fullmatch(r"[a-fA-F0-9]{32}",account) and pages and resources,"Credential unavailable")
    opener=urllib.request.build_opener(NoRedirect())
    base="https://api.cloudflare.com/client/v4/accounts/"+account
    def request(path,token,method="GET",data=None,ctype=None):
        headers={"Authorization":"Bearer "+token,"User-Agent":"KINDELORA-QA/1.0"}
        if ctype: headers["Content-Type"]=ctype
        if method=="PUT": headers["cf-r2-storage-class"]="Standard"
        req=urllib.request.Request(base+path,method=method,data=data,headers=headers)
        with opener.open(req,timeout=45) as r: return r.read(8_000_001)
    def result(path,token,method="GET",data=None,ctype=None):
        body=json.loads(request(path,token,method,data,ctype))
        require(body.get("success") is True and body.get("result") is not None,"API unsuccessful")
        return body["result"]
    cfg=result("/pages/projects/kindelora",pages)["deployment_configs"]
    prod,prev=cfg["production"],cfg["preview"]
    pr=(prod.get("r2_buckets") or {}).get("WELLBEING_PRIVATE",{}).get("name")
    sr=(prev.get("r2_buckets") or {}).get("WELLBEING_PRIVATE",{}).get("name")
    require(pr=="kindelora-wellbeing-production" and sr==BUCKET and pr!=sr,"R2 isolation failed")
    for c in (prod,prev):
        flag=(c.get("env_vars") or {}).get("KINDELORA_WELLBEING_RELEASE_APPROVED")
        require(flag is None or (flag.get("type")=="plain_text" and flag.get("value")=="false"),"Release flag is not inactive")
    path="/r2/buckets/"+BUCKET
    b=result(path,resources)
    require(b.get("name")==BUCKET and b.get("storage_class")=="Standard","Wrong bucket or storage class")
    require(result(path+"/domains/managed",resources).get("enabled") is False and
            result(path+"/domains/custom",resources).get("domains")==[],"Bucket is not private")
    for sid,raw,digest in prepared:
        key=prefix+sid+"/"+digest+".mp3"
        object_path=path+"/objects/"+key
        try:
            existing=request(object_path,resources)
        except urllib.error.HTTPError as exc:
            if exc.code!=404: raise
            existing=None
        if existing is None:
            uploaded=result(object_path,resources,"PUT",raw,"audio/mpeg")
            require(uploaded.get("key")==key and int(uploaded.get("size",-1))==len(raw),"Upload response mismatch")
        else:
            require(existing==raw,"Existing content-addressed draft differs; refusing overwrite")
        require(hashlib.sha256(request(object_path,resources)).hexdigest()==digest,"Private draft readback mismatch")
        print("PASS:",sid,"private draft byte-for-byte readback",digest)
    require(result("/pages/projects/kindelora",pages)["deployment_configs"]==cfg,"Configuration changed during transfer")
    print("PASS:",len(prepared),"private Preview draft objects verified. No approved objects, catalogue, flags or production data changed.")
    print("STOP: draft transport only; listening, rights, entitlement playback and production release are not verified.")

if __name__=="__main__":
    try:
        transfer(prepare(pathlib.Path("source-draft"),pathlib.Path("mastered-draft")))
    except urllib.error.HTTPError as exc:
        sys.exit("BLOCKED: Cloudflare HTTP "+str(exc.code))
    except ValueError as exc:
        sys.exit("BLOCKED: "+str(exc))
    except Exception:
        sys.exit("BLOCKED: draft preparation or transfer failed")
