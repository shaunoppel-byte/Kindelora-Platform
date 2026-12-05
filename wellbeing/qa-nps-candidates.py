"""Acquire public NPS audio from exact publisher pages. First-pass diagnostics only."""
import hashlib
import json
import math
import pathlib
import re
import subprocess
import tempfile
import urllib.parse
import urllib.request
from bs4 import BeautifulSoup
ROOT=pathlib.Path(__file__).resolve().parent
LIMIT=64*1024*1024
def valid_url(url):
    u=urllib.parse.urlsplit(url)
    return u.scheme=="https" and u.hostname in {"www.nps.gov","nps.gov","home.nps.gov"} and not u.username and not u.password and u.port in (None,443)
class Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        if not valid_url(newurl): raise ValueError("Untrusted redirect")
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def fetch(url,limit):
    if not valid_url(url): raise ValueError("Untrusted publisher URL")
    request=urllib.request.Request(url,headers={"User-Agent":"KINDELORA-Wellbeing-QA/1.0"})
    with urllib.request.build_opener(Redirect()).open(request,timeout=45) as r:
        if not valid_url(r.geturl()): raise ValueError("Untrusted final URL")
        body=r.read(limit+1)
        if not 0<len(body)<=limit: raise ValueError("Response size outside bound")
        return body,r.geturl(),r.headers.get("Content-Type","")
def select_audio(html,title,page):
    soup=BeautifulSoup(html,"html.parser")
    headings=[h for h in soup.find_all(["h2","h3","h4"]) if " ".join(h.stripped_strings)==title]
    if len(headings)!=1: raise ValueError("Missing or ambiguous publisher heading")
    # Narrowest enclosing section with audio; never select a neighbour's media.
    for parent in headings[0].parents:
        if parent.name in ("body","html","main"): break
        if any(h is not headings[0] for h in parent.find_all(["h2","h3","h4"])):
            break
        urls=set()
        for tag in parent.find_all(True):
            for attr,val in tag.attrs.items():
                if not isinstance(val,str): continue
                if attr not in ("src","href","data-src","data-url","data-audio","data-audio-src","data-audio-url","data-file","data-mp3"): continue
                url=urllib.parse.urljoin(page,val)
                if valid_url(url) and urllib.parse.urlsplit(url).path.lower().endswith((".mp3",".wav",".ogg",".m4a")): urls.add(url)
        if len(urls)>1: raise ValueError("Ambiguous publisher audio")
        if len(urls)==1: return urls.pop()
    raise ValueError("Publisher audio URL not exposed in exact item")
def run(args,timeout=180):
    return subprocess.run(args,capture_output=True,text=True,check=True,timeout=timeout)
def qa(row,root):
    if row["approved"] is not False or not re.fullmatch(r"[a-z0-9-]+",row["candidate"]): raise ValueError("Unexpected approval or identity")
    rights,_,_=fetch(row["licenseEvidence"],4*1024*1024)
    text=" ".join(BeautifulSoup(rights,"html.parser").stripped_strings).lower()
    if "public domain" not in text or "download" not in text: raise ValueError("Publisher reuse declaration missing")
    page,url,_=fetch(row["source"],4*1024*1024)
    media=select_audio(page,row["title"],url)
    raw,actual_url,ctype=fetch(media,LIMIT)
    if not (ctype.startswith("audio/") or ctype.startswith("application/octet-stream")): raise ValueError("Unexpected audio response")
    path=root/(row["candidate"]+".source")
    path.write_bytes(raw)
    info=json.loads(run(["ffprobe","-v","error","-show_entries","format=duration:stream=codec_name,codec_type","-of","json",str(path)]).stdout)
    streams=info["streams"];duration=float(info["format"]["duration"])
    if len(streams)!=1 or streams[0]["codec_type"]!="audio" or not math.isfinite(duration) or not 0<duration<=3600: raise ValueError("Invalid source audio")
    run(["ffmpeg","-v","error","-xerror","-i",str(path),"-f","null","-"])
    stats=run(["ffmpeg","-hide_banner","-nostats","-i",str(path),"-af","silencedetect=n=-50dB:d=3,volumedetect","-f","null","-"]).stderr
    return {"candidate":row["candidate"],"download":actual_url,"sourceSha256":hashlib.sha256(raw).hexdigest(),"sourceBytes":len(raw),"duration":duration,"codec":streams[0]["codec_name"],"fullDecodeVerified":True,"durationEligible":duration>=120,"silenceEvents":stats.count("silence_start:"),"volumeMetrics":[x.strip() for x in stats.splitlines() if "mean_volume:" in x or "max_volume:" in x],"approved":False,"deploymentVerified":False}
def main():
    rows=json.loads((ROOT/"nps-candidates-batch-02.json").read_text())
    if not isinstance(rows,list) or not 0<len(rows)<=8 or len({r["candidate"] for r in rows})!=len(rows): raise ValueError("Unexpected batch")
    report=[]
    with tempfile.TemporaryDirectory(prefix="wellbeing-nps-qa-") as directory:
        for row in rows:
            try: report.append(qa(row,pathlib.Path(directory)))
            except Exception as exc: report.append({"candidate":row["candidate"],"error":str(exc)[:240],"approved":False,"deploymentVerified":False})
    print(json.dumps(report,indent=2))
    if not any(r.get("fullDecodeVerified") for r in report): raise SystemExit("No successful acquisitions")
if __name__=="__main__": main()
