"""Reproduce the exact original, then build a separate MP3 compatibility derivative for QA only."""
import hashlib
import importlib
import json
import pathlib
import re
import sys
qa=importlib.import_module("qa-commons-originals")
PIN="8015cbcf2e8016ccdcaab103342cc53c105f2592e29c0fa754285c9b54bfaaba"
def require(ok,msg):
    if not ok: raise ValueError(msg)
def metrics(summary):
    loud=re.search(r"^\s*I:\s*(-?\d+(?:\.\d+)?) LUFS",summary,re.M)
    peak=re.search(r"^\s*Peak:\s*(-?\d+(?:\.\d+)?) dBFS",summary,re.M)
    require(loud and peak,"Missing loudness or peak evidence")
    return float(loud[1]),float(peak[1])
def quality(summary):
    loud,peak=metrics(summary)
    require(-35<=loud<=-16 and peak<=-1,"Outside candidate soundscape screening limits")
    return loud,peak
def main(root):
    root.mkdir(exist_ok=False)
    row=next(r for r in qa.ROWS if r[0]=="commons-lake-waves")
    original=qa.inspect(row,root)
    require(original["sha256"]==PIN and original["sourceMetadataVerified"] and original["fullDecodeVerified"] and original["license"]=="Public domain","Source evidence changed")
    source=root/"commons-lake-waves.ogg"
    require(hashlib.sha256(source.read_bytes()).hexdigest()==PIN,"Original changed")
    quality(original["loudnessSummary"])
    dest=root/"lake-waves.mp3"
    qa.qa.run(["ffmpeg","-v","error","-xerror","-i",str(source),"-map","0:a:0","-map_metadata","-1","-c:a","libmp3lame","-b:a","320k",str(dest)])
    probe=json.loads(qa.qa.run(["ffprobe","-v","error","-show_entries","format=duration:stream=codec_name,codec_type,sample_rate,channels","-of","json",str(dest)]).stdout)
    d=float(probe["format"]["duration"])
    require(len(probe["streams"])==1 and probe["streams"][0]["codec_name"]=="mp3" and probe["streams"][0]["channels"]==2 and probe["streams"][0]["sample_rate"]=="44100" and abs(d-original["duration"])<=0.1,"Derivative format/duration mismatch")
    qa.qa.run(["ffmpeg","-v","error","-xerror","-i",str(dest),"-f","null","-"])
    summary=qa.qa.run(["ffmpeg","-hide_banner","-nostats","-i",str(dest),"-af","ebur128=peak=true","-f","null","-"]).stderr.rsplit("Summary:",1)[-1]
    require(abs(quality(summary)[0]-quality(original["loudnessSummary"])[0])<=0.5,"Derivative loudness changed")
    require(hashlib.sha256(source.read_bytes()).hexdigest()==PIN,"Original not preserved")
    evidence={"source":original,"derivative":{"sha256":hashlib.sha256(dest.read_bytes()).hexdigest(),"bytes":dest.stat().st_size,"duration":d,"codec":"mp3","loudnessSummary":summary.strip(),"fullDecodeVerified":True,"conversion":"320 kbps MP3; format compatibility only; no gain, trimming or looping"},"approved":False,"deploymentVerified":False}
    (root/"evidence.json").write_text(json.dumps(evidence,indent=2))
    print(json.dumps(evidence,indent=2))
if __name__=="__main__":
    main(pathlib.Path(sys.argv[1]))
