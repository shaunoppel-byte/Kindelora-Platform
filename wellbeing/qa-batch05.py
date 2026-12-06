"""Exact bedtime master reproduction and a direct publisher-guided audio candidate.
No publication, no approvals, no secrets. All output lives in disposable runner storage.
"""
import hashlib
import importlib
import json
import math
import pathlib
import sys
import urllib.parse
import urllib.request
from bs4 import BeautifulSoup
sleep=importlib.import_module("qa-batch04")
qa=importlib.import_module("qa-nps-candidates")
ROOT=sleep.ROOT
BASELINE={"count":12,"sha256":"4cc89e3bd9d02170e3169db2d97805e114a2c48f47bbed1aab06620f1002e1f5","releaseRun":47628028489}
HOME="https://morethanmindful.com/?full-site=true"
LICENCES="https://morethanmindful.com/guided-meditations/"
LICENSE="https://creativecommons.org/licenses/by-nd/3.0/"
MEDIA="https://morethanmindful.com/wp-content/uploads/metta.mp3"
def require(ok,msg):
    if not ok: raise ValueError(msg)
def verify_sleep_pin(result,pin):
    require(pin["approved"] is False and pin["commercialRightsVerified"] is False,"Unexpected prior candidate state")
    for k in ("candidate","sourceSha256","sourceBytes","duration","fullDecodeVerified","silenceEvents"):
        require(result[k]==pin[k],"Exact bedtime source differs: "+k)
    require(result["approved"] is False and result["commercialRightsVerified"] is False,"Candidate must remain unapproved")
def trusted_publisher(url):
    u=urllib.parse.urlsplit(url)
    return u.scheme=="https" and u.hostname in ("morethanmindful.com","www.morethanmindful.com") and u.port in (None,443) and not u.username and not u.password
class Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        require(trusted_publisher(newurl),"Untrusted publisher redirect")
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def fetch(url,limit):
    require(trusted_publisher(url),"Untrusted publisher URL")
    request=urllib.request.Request(url,headers={"User-Agent":"KINDELORA-Wellbeing-QA/1.0"})
    with urllib.request.build_opener(Redirect()).open(request,timeout=40) as r:
        require(trusted_publisher(r.geturl()),"Untrusted final URL")
        raw=r.read(limit+1)
        require(0<len(raw)<=limit,"Response size outside bound")
        return raw,r.headers.get("Content-Type","")
def verify_guided_source(home,terms):
    page=BeautifulSoup(home,"html.parser")
    words=" ".join(page.stripped_strings)
    require("Steve Diamond" in words and "Lovingkindness (Metta) Meditation" in words,"Publisher identity missing")
    urls=[urllib.parse.urljoin(HOME,x.get(a,"")) for x in page.find_all(["a","audio","source"]) for a in ("href","src") if x.get(a)]
    require(MEDIA in urls,"Exact published original not linked")
    terms=BeautifulSoup(terms,"html.parser")
    require("No Derivatives" in " ".join(terms.stripped_strings) and any(x.get("href","").rstrip("/")==LICENSE.rstrip("/") for x in terms.find_all("a")),"Exact licence declaration absent")
def guided(root):
    home,_=fetch(HOME,4*1024*1024)
    terms,_=fetch(LICENCES,4*1024*1024)
    verify_guided_source(home,terms)
    raw,ctype=fetch(MEDIA,64*1024*1024)
    require(ctype.startswith("audio/") or ctype.startswith("application/octet-stream"),"Not audio")
    path=root/"metta.mp3";path.write_bytes(raw)
    info=json.loads(qa.run(["ffprobe","-v","error","-show_entries","format=duration:stream=codec_name,codec_type","-of","json",str(path)]).stdout)
    d=float(info["format"]["duration"]); streams=info["streams"]
    require(len(streams)==1 and streams[0]["codec_type"]=="audio" and streams[0]["codec_name"]=="mp3" and math.isfinite(d) and 120<=d<=3600,"Unsupported original audio")
    qa.run(["ffmpeg","-v","error","-xerror","-i",str(path),"-f","null","-"])
    stats=qa.run(["ffmpeg","-hide_banner","-nostats","-i",str(path),"-af","silencedetect=n=-50dB:d=3,volumedetect","-f","null","-"]).stderr
    return {"candidate":"metta","source":HOME,"download":MEDIA,"licence":LICENSE,"sourceSha256":hashlib.sha256(raw).hexdigest(),"sourceBytes":len(raw),"duration":d,"fullDecodeVerified":True,"silenceEvents":stats.count("silence_start:"),"volumeMetrics":[x.strip() for x in stats.splitlines() if "mean_volume:" in x or "max_volume:" in x],"commercialRightsVerified":False,"approved":False,"deploymentVerified":False}
def main(root):
    root.mkdir(exist_ok=False)
    rows=json.loads((ROOT/"expansion-batch-04.json").read_text())["sleep"]
    pins=json.loads((ROOT/"third-expansion-source-review.json").read_text())["sleepHold"]["recordings"]
    require(len(rows)==len(pins)==4 and {r["candidate"] for r in rows}=={p["candidate"] for p in pins},"Unexpected sleep register")
    page,_=sleep.fetch(rows[0]["source"],4*1024*1024)
    for row in rows:
        result=sleep.sleep_qa(row,root,page)
        pin=next(p for p in pins if p["candidate"]==row["candidate"])
        verify_sleep_pin(result,pin)
        print("PASS:",row["candidate"],"exact original MP3 and full decode")
    try:
        report=guided(root)
    except Exception as e:
        report={"candidate":"metta","errorType":type(e).__name__,"approved":False,"deploymentVerified":False}
    print(json.dumps({"baseline":BASELINE,"guidedCandidate":report,"approved":False,"deploymentVerified":False},indent=2))
if __name__=="__main__": main(pathlib.Path(sys.argv[1]))
