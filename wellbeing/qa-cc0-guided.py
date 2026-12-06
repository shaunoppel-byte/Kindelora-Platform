"""Read primary Archive metadata and acquire one exact CC0 candidate, without approval."""
import hashlib
import importlib
import json
import math
import pathlib
import re
import sys
import urllib.parse
from bs4 import BeautifulSoup
archive=importlib.import_module("qa-batch04")
qa=importlib.import_module("qa-nps-candidates")
ROOT=pathlib.Path(__file__).resolve().parent
def require(ok,msg):
    if not ok: raise ValueError(msg)
def cc0(url):
    return url in ("http://creativecommons.org/publicdomain/zero/1.0/","https://creativecommons.org/publicdomain/zero/1.0/","https://creativecommons.org/publicdomain/zero/1.0")
def metadata(identifier):
    require(re.fullmatch(r"[A-Za-z0-9_-]+",identifier),"Invalid item identifier")
    raw,_=archive.fetch("https://archive.org/metadata/"+identifier,4*1024*1024)
    data=json.loads(raw)
    require(data.get("metadata",{}).get("identifier")==identifier,"Wrong item metadata")
    return data
def verify_item(data,row):
    m=data["metadata"]
    require(m.get("identifier")==row["identifier"] and m.get("title")==row["title"] and m.get("creator")==row["creator"] and m.get("mediatype")=="audio","Wrong item identity")
    require(cc0(m.get("licenseurl")),"Exact item CC0 dedication not verified")
    require(str(m.get("access-restricted-item","false")).lower()!="true","Restricted item")
    matches=[f for f in data["files"] if f.get("name")==row["filename"]]
    require(len(matches)==1,"Exact media missing or ambiguous")
    f=matches[0]
    require(f.get("source") in ("original","derivative") and str(f.get("private","false")).lower()!="true","Unexpected file origin or restricted media")
    require(re.fullmatch(r"[0-9a-f]{40}",f.get("sha1","")) is not None,"Archive file checksum missing")
    size=int(f["size"])
    require(0<size<=64*1024*1024,"Media size outside bound")
    return f,size
def verify_publisher_page(page,row):
    words=" ".join(BeautifulSoup(page,"html.parser").stripped_strings)
    require(row["title"] in words and row["creator"] in words and "Uploaded by" in words and row["publisher"] in words and "CC0 1.0 Universal" in words,"Primary publisher or licence page mismatch")
def validate_media(info):
    streams=info.get("streams")
    require(isinstance(streams,list) and 1<=len(streams)<=2,"Unexpected stream count")
    audio=[s for s in streams if s.get("codec_type")=="audio"]
    require(len(audio)==1 and audio[0].get("codec_name")=="mp3","Expected exactly one MP3 audio stream")
    for stream in streams:
        if stream is audio[0]: continue
        require(stream.get("codec_type")=="video" and stream.get("codec_name") in ("mjpeg","png") and stream.get("disposition",{}).get("attached_pic")==1,"Unexpected non-audio stream; only attached still artwork permitted")
    try: duration=float(info.get("format",{}).get("duration"))
    except (ValueError,TypeError): raise ValueError("Invalid media duration")
    require(math.isfinite(duration) and 120<=duration<=3600,"Duration outside accepted range")
    return duration,len(streams)-1
def acquire(row,root):
    require(row["approved"] is False,"Candidate must remain unapproved")
    page,_=archive.fetch(row["source"],4*1024*1024)
    verify_publisher_page(page,row)
    data=metadata(row["identifier"])
    f,size=verify_item(data,row)
    url="https://archive.org/download/"+row["identifier"]+"/"+urllib.parse.quote(row["filename"],safe="")
    raw,ctype=archive.fetch(url,size)
    require(ctype.startswith("audio/") or ctype.startswith("application/octet-stream"),"Not audio")
    require(len(raw)==size and hashlib.sha1(raw).hexdigest()==f["sha1"],"Archive bytes or checksum mismatch")
    path=root/(row["candidate"]+".mp3")
    path.write_bytes(raw)
    info=json.loads(qa.run(["ffprobe","-v","error","-show_entries","format=duration:stream=codec_name,codec_type:stream_disposition=attached_pic","-of","json",str(path)]).stdout)
    print(json.dumps({"candidate":row["candidate"],"verifiedArchiveSha1":f["sha1"],"sourceBytes":len(raw),"probe":info},indent=2),flush=True)
    d,cover_count=validate_media(info)
    # Decode the entire audio stream explicitly; never edit the downloaded original.
    qa.run(["ffmpeg","-v","error","-xerror","-i",str(path),"-map","0:a:0","-vn","-f","null","-"])
    stats=qa.run(["ffmpeg","-hide_banner","-nostats","-i",str(path),"-map","0:a:0","-vn","-af","silencedetect=n=-50dB:d=3,volumedetect","-f","null","-"]).stderr
    return {"candidate":row["candidate"],"download":url,"archiveFileOrigin":f["source"],"archiveSha1":f["sha1"],"sourceSha256":hashlib.sha256(raw).hexdigest(),"sourceBytes":len(raw),"duration":d,"codec":"mp3","attachedCoverImages":cover_count,"fullDecodeVerified":True,"strictReleaseContainerEligible":cover_count==0,"silenceEvents":stats.count("silence_start:"),"volumeMetrics":[x.strip() for x in stats.splitlines() if "mean_volume:" in x or "max_volume:" in x],"primaryCC0DeclarationVerified":True,"commercialRightsVerified":False,"approved":False,"deploymentVerified":False}
def main(root):
    root.mkdir(exist_ok=False)
    reg=json.loads((ROOT/"cc0-guided-candidates.json").read_text())
    row=reg["candidate"]
    screen=[]
    for lead in reg["screenOnly"]:
        try:
            m=metadata(lead["identifier"])["metadata"]
            screen.append({"identifier":lead["identifier"],"title":m.get("title"),"creator":m.get("creator"),"licenseurl":m.get("licenseurl"),"primaryCC0Declaration":cc0(m.get("licenseurl")),"approved":False,"downloaded":False})
        except Exception as exc:
            screen.append({"identifier":lead["identifier"],"errorType":type(exc).__name__,"approved":False,"downloaded":False})
    print(json.dumps({"metadataScreen":screen},indent=2))
    report=acquire(row,root)
    print(json.dumps(report,indent=2))
if __name__=="__main__": main(pathlib.Path(sys.argv[1]))
