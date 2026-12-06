"""Lossless audio compatibility and additional guided acquisition; never publish."""
import hashlib
import importlib
import json
import pathlib
import sys
import re
cc0=importlib.import_module("qa-cc0-guided")
guided=importlib.import_module("qa-batch03-guided")
qa=importlib.import_module("qa-nps-candidates")
def require(ok,msg):
    if not ok: raise ValueError(msg)
def verify_pin(result,pin):
    for k in ("candidate","sourceSha256","archiveSha1","sourceBytes","duration","attachedCoverImages","fullDecodeVerified"):
        require(result.get(k)==pin[k],"Exact source differs: "+k)
    require(result["approved"] is False and result["commercialRightsVerified"] is False and pin["approved"] is False and pin["commercialRightsVerified"] is False,"Unauthorized approval")
def probe(path):
    return json.loads(qa.run(["ffprobe","-v","error","-show_entries","format=duration,format_name:stream=codec_name,codec_type:stream_disposition=attached_pic","-of","json",str(path)]).stdout)
def pcm_hash(path):
    value=qa.run(["ffmpeg","-v","error","-xerror","-i",str(path),"-map","0:a:0","-c:a","pcm_s16le","-f","hash","-hash","sha256","-"]).stdout.strip()
    require(re.fullmatch(r"SHA256=[0-9a-f]{64}",value) is not None,"Unexpected decoded audio digest")
    return value
def remux(source,target):
    require(not target.exists() and source.resolve()!=target.resolve(),"Output must be a separate new file")
    original=probe(source)
    duration,count=cc0.validate_media(original)
    require("mp3" in original["format"].get("format_name","").split(",") and count==1,"Expected original MP3 with cover")
    original_digest=hashlib.sha256(source.read_bytes()).hexdigest()
    before=pcm_hash(source)
    qa.run(["ffmpeg","-v","error","-xerror","-n","-i",str(source),"-map","0:a:0","-c:a","copy","-map_metadata","-1","-vn",str(target)])
    out=probe(target)
    d,cover=cc0.validate_media(out)
    require("mp3" in out["format"].get("format_name","").split(",") and cover==0 and abs(d-duration)<=0.5,"Remux container or duration changed")
    after=pcm_hash(target)
    require(before==after,"Decoded audio changed; not eligible")
    require(original_digest==hashlib.sha256(source.read_bytes()).hexdigest(),"Original altered")
    stats=qa.run(["ffmpeg","-hide_banner","-nostats","-i",str(source),"-map","0:a:0","-af","ebur128=peak=true","-f","null","-"]).stderr
    # Return only summary metrics, never infer subjective quality from them.
    summary=stats.rsplit("Summary:",1)[-1]
    require("Integrated loudness:" in summary,"Loudness analysis unavailable")
    return {"sourceSha256":original_digest,"candidateSha256":hashlib.sha256(target.read_bytes()).hexdigest(),"candidateBytes":target.stat().st_size,"duration":d,"decodedPcmSha256":before.split("=")[1],"decodedAudioIdentical":True,"creativeAudioChanges":False,"originalPreserved":True,"loudnessSummary":summary.strip(),"approved":False,"commercialRightsVerified":False,"deploymentVerified":False}
def main(root):
    root.mkdir(exist_ok=False)
    reg=json.loads((cc0.ROOT/"breath-expansion-next.json").read_text())
    row=json.loads((cc0.ROOT/"cc0-guided-candidates.json").read_text())["candidate"]
    result=cc0.acquire(row,root)
    verify_pin(result,reg["breath"])
    print("PASS: exact CC0 original reproduced; no approval")
    try:
        report=remux(root/"yonten-breath.mp3",root/"yonten-breath-audio-only.mp3")
    except Exception as exc:
        report={"blockedReason":str(exc) if isinstance(exc,ValueError) else type(exc).__name__,"decodedAudioIdentical":False,"approved":False}
        (root/"yonten-breath-audio-only.mp3").unlink(missing_ok=True)
    print(json.dumps({"compatibility":report},indent=2))
    acquisitions=[]
    try: feed,profile=guided.publisher_feed()
    except Exception: feed=None;profile=False
    for candidate in reg["guided"]:
        try:
            require(feed is not None,"Publisher feed unavailable")
            acquisitions.append(guided.guided_qa(candidate,feed,root,profile))
        except Exception as exc:
            acquisitions.append({"candidate":candidate["candidate"],"errorType":type(exc).__name__,"approved":False,"deploymentVerified":False})
    print(json.dumps({"newGuidedCandidates":acquisitions,"successfulDownloads":sum(x.get("fullDecodeVerified") is True for x in acquisitions),"approved":False,"deploymentVerified":False},indent=2))
if __name__=="__main__": main(pathlib.Path(sys.argv[1]))
