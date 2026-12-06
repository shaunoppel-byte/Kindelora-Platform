"""Reproduce all three batch-03 nature masters and inspect four original bedtime chapters."""
import importlib
import hashlib
import json
import math
import pathlib
import re
import sys
import urllib.parse
import urllib.request
from bs4 import BeautifulSoup
qa=importlib.import_module("qa-nps-candidates")
ROOT=qa.ROOT
def require(ok,msg):
    if not ok: raise ValueError(msg)
def valid_url(url):
    u=urllib.parse.urlsplit(url)
    h=u.hostname or ""
    return u.scheme=="https" and not u.username and not u.password and u.port in (None,443) and (h in {"librivox.org","www.librivox.org","archive.org","www.archive.org"} or h.endswith(".archive.org"))
class Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        require(valid_url(newurl),"Untrusted redirect")
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def fetch(url,limit):
    require(valid_url(url),"Untrusted publisher URL")
    request=urllib.request.Request(url,headers={"User-Agent":"KINDELORA-Wellbeing-QA/1.0"})
    with urllib.request.build_opener(Redirect()).open(request,timeout=45) as r:
        require(valid_url(r.geturl()),"Untrusted final URL")
        body=r.read(limit+1)
        require(0<len(body)<=limit,"Response outside bound")
        return body,r.headers.get("Content-Type","")
def exact_link(page,row):
    soup=BeautifulSoup(page,"html.parser")
    words=" ".join(soup.stripped_strings)
    require("Cori Samuel" in words and "whisper" in words.lower() and "Kenneth Grahame" in words,"Narrator or edition mismatch")
    links=[a for a in soup.find_all("a",href=True) if " ".join(a.stripped_strings)==row["title"]]
    require(len(links)==1,"Exact chapter link missing or ambiguous")
    u=urllib.parse.urlsplit(urllib.parse.urljoin(row["source"],links[0]["href"]))
    expected=urllib.parse.urlsplit(row["download"])
    require(valid_url(u.geturl()) and u.path==expected.path and u.hostname in ("archive.org","www.archive.org"),"Chapter download mismatch")
    return row["download"]
def sleep_qa(row,root,page):
    require(row["approved"] is False and row["commercialRightsVerified"] is False and re.fullmatch(r"[a-z0-9-]+",row["candidate"]),"Unexpected candidate")
    raw,ctype=fetch(exact_link(page,row),64*1024*1024)
    require(ctype.startswith("audio/") or ctype.startswith("application/octet-stream"),"Not audio")
    path=root/(row["candidate"]+".mp3")
    path.write_bytes(raw)
    info=json.loads(qa.run(["ffprobe","-v","error","-show_entries","format=duration:stream=codec_name,codec_type","-of","json",str(path)]).stdout)
    d=float(info["format"]["duration"]); streams=info["streams"]
    require(len(streams)==1 and streams[0]["codec_type"]=="audio" and streams[0]["codec_name"]=="mp3" and math.isfinite(d) and 120<=d<=3600 and abs(d-row["duration"])<=3,"Unexpected source format or duration")
    qa.run(["ffmpeg","-v","error","-xerror","-i",str(path),"-f","null","-"])
    stats=qa.run(["ffmpeg","-hide_banner","-nostats","-i",str(path),"-af","silencedetect=n=-50dB:d=3,volumedetect","-f","null","-"]).stderr
    return {"candidate":row["candidate"],"sourceSha256":hashlib.sha256(raw).hexdigest(),"sourceBytes":len(raw),"duration":d,"codec":"mp3","fullDecodeVerified":True,"silenceEvents":stats.count("silence_start:"),"volumeMetrics":[x.strip() for x in stats.splitlines() if "mean_volume:" in x or "max_volume:" in x],"commercialRightsVerified":False,"approved":False,"deploymentVerified":False}
def main(root):
    root.mkdir(exist_ok=False)
    reg=json.loads((ROOT/"expansion-batch-04.json").read_text())
    rows=json.loads((ROOT/"expansion-batch-03.json").read_text())["newNps"]
    pins=json.loads((ROOT/"batch-03-technical-evidence.json").read_text())["recordings"]
    require(len(rows)==len(pins)==3,"Unexpected nature register")
    for p in pins:
        row=next(r for r in rows if r["candidate"]==p["candidate"])
        result=qa.qa(row,root)
        for k in ("download","sourceSha256","sourceBytes","duration","codec","fullDecodeVerified","durationEligible"):
            require(result[k]==p[k],"Exact nature master changed: "+k)
        (root/(row["candidate"]+".source")).rename(root/(row["candidate"]+".mp3"))
        print("PASS:",row["candidate"],"exact source and full decode")
    report=[]
    try:
        page,_=fetch(reg["sleep"][0]["source"],4*1024*1024)
        rights,_=fetch(reg["sleep"][0]["rightsEvidence"],4*1024*1024)
        require("public domain" in " ".join(BeautifulSoup(rights,"html.parser").stripped_strings).lower(),"Publisher rights declaration unavailable")
    except Exception:
        page=None
    for row in reg["sleep"]:
        try:
            require(page is not None,"Source page unavailable")
            report.append(sleep_qa(row,root,page))
        except Exception as e:
            report.append({"candidate":row["candidate"],"errorType":type(e).__name__,"approved":False,"deploymentVerified":False})
    print(json.dumps({"sleepCandidates":report,"approved":False,"deploymentVerified":False},indent=2))
if __name__=="__main__": main(pathlib.Path(sys.argv[1]))
