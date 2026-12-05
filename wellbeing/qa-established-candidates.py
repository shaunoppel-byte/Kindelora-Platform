"""Download pinned public sources to temporary disk; verify exact bytes and full decode.
No production writes, no automatic approval, no audio artifacts.
"""
import hashlib
import json
import math
import pathlib
import re
import subprocess
import tempfile
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent
def run(args, timeout=180):
    return subprocess.run(args, check=True, capture_output=True, text=True, timeout=timeout)
def probe(path):
    data = json.loads(run(["ffprobe","-v","error","-show_entries","format=duration:stream=codec_name,codec_type","-of","json",str(path)]).stdout)
    streams = data["streams"]
    if len(streams)!=1 or streams[0]["codec_type"]!="audio":
        raise ValueError("Expected one audio stream")
    return float(data["format"]["duration"]), streams[0]["codec_name"]
def digest(path, algorithm):
    h = hashlib.new(algorithm)
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()
def validate_entry(entry):
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*",entry["candidate"]) or entry["approved"] is not False:
        raise ValueError("Invalid candidate identity or approval state")
    if not re.fullmatch(r"[a-f0-9]{40}",entry["sourceSha1"]) or type(entry["sourceBytes"]) is not int or not 0<entry["sourceBytes"]<=100*1024*1024:
        raise ValueError("Invalid source pin")
    if not isinstance(entry["duration"],(int,float)) or not math.isfinite(entry["duration"]) or not 0<entry["duration"]<=3600:
        raise ValueError("Invalid source duration")
    if entry["license"] not in {"PD-self","CC0-1.0"}:
        raise ValueError("Unreviewed licence for this acquisition batch")
def download(entry,path):
    validate_entry(entry)
    url=entry["download"]
    if urllib.parse.urlsplit(url).netloc!="upload.wikimedia.org" or not url.startswith("https://"):
        raise ValueError("Unexpected source host")
    request=urllib.request.Request(url,headers={"User-Agent":"KINDELORA-Wellbeing-QA/1.0 (source-integrity verification)"})
    with urllib.request.urlopen(request,timeout=45) as response:
        if urllib.parse.urlsplit(response.geturl()).netloc!="upload.wikimedia.org":
            raise ValueError("Unexpected redirect")
        size=0
        with path.open("xb") as f:
            while chunk:=response.read(65536):
                size+=len(chunk)
                if size>entry["sourceBytes"]:
                    raise ValueError("Unexpected file length")
                f.write(chunk)
    if size!=entry["sourceBytes"] or digest(path,"sha1")!=entry["sourceSha1"]:
        raise ValueError("Source checksum or length mismatch")
def decode(path):
    run(["ffmpeg","-v","error","-xerror","-i",str(path),"-f","null","-"])
def check(entry,root):
    validate_entry(entry)
    source=root/(entry["candidate"]+".ogg")
    output=root/(entry["candidate"]+".mp3")
    download(entry,source)
    seconds,codec=probe(source)
    if codec!="vorbis" or not math.isfinite(seconds) or abs(seconds-entry["duration"])>0.5:
        raise ValueError("Source format or duration mismatch")
    decode(source)
    run(["ffmpeg","-v","error","-xerror","-i",str(source),"-map","0:a:0","-c:a","libmp3lame","-b:a","192k","-map_metadata","-1",str(output)])
    duration,codec=probe(output)
    if codec!="mp3" or not math.isfinite(duration) or abs(duration-seconds)>0.5:
        raise ValueError("Converted duration or format mismatch")
    decode(output)
    stats=run(["ffmpeg","-hide_banner","-nostats","-i",str(output),"-af","silencedetect=n=-50dB:d=3,volumedetect","-f","null","-"]).stderr
    return {"candidate":entry["candidate"],"sourceSha256":digest(source,"sha256"),"mp3Sha256":digest(output,"sha256"),"duration":duration,"sourceBytes":source.stat().st_size,"mp3Bytes":output.stat().st_size,"fullDecodeVerified":True,"silenceEvents":len(re.findall(r"silence_start:",stats)),"volumeMetrics":[x.strip() for x in stats.splitlines() if "mean_volume:" in x or "max_volume:" in x],"approved":False,"deploymentVerified":False}
def main():
    entries=json.loads((ROOT/"established-candidates-batch-01.json").read_text())
    if not isinstance(entries,list) or not entries or len(entries)>15 or len({e["candidate"] for e in entries})!=len(entries):
        raise ValueError("Empty, duplicate or oversized acquisition register")
    report=[]
    with tempfile.TemporaryDirectory(prefix="wellbeing-source-qa-") as directory:
        for entry in entries:
            try:
                report.append(check(entry,pathlib.Path(directory)))
            except Exception as exc:
                report.append({"candidate":entry["candidate"],"error":str(exc)[:300],"approved":False,"deploymentVerified":False})
    print(json.dumps(report,indent=2))
    if any("error" in row for row in report):
        raise SystemExit(1)
if __name__=="__main__":
    main()
