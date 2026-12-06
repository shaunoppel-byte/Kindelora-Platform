"""Official DVIDS syndicated edition, separate from the SoundCloud feed. Candidate QA only."""
import hashlib
import importlib
import json
import math
import pathlib
import re
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
qa=importlib.import_module("qa-nps-candidates")
ROOT=pathlib.Path(__file__).resolve().parent
LIMIT=64*1024*1024
SERIES="https://www.dvidshub.net/podcast/530/military-meditation-coach"
FEED="https://www.dvidshub.net/rss/podcast/530"
LOOKUP="https://itunes.apple.com/lookup?id=1630223112&entity=podcast&country=us"
def require(ok,msg):
    if not ok: raise ValueError(msg)
def trusted(url):
    u=urllib.parse.urlsplit(url)
    return u.scheme=="https" and u.hostname in {"www.dvidshub.net","dvidshub.net","media.dvidshub.net","media-cdn.dvidshub.net","itunes.apple.com"} and not u.username and not u.password and u.port in (None,443)
class Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        require(trusted(newurl),"Untrusted publisher redirect")
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def fetch(url,limit):
    require(trusted(url),"Untrusted publisher URL")
    request=urllib.request.Request(url,headers={"User-Agent":"KINDELORA-Wellbeing-QA/1.0"})
    with urllib.request.build_opener(Redirect()).open(request,timeout=40) as response:
        require(trusted(response.geturl()),"Untrusted final URL")
        raw=response.read(limit+1)
        require(0<len(raw)<=limit,"Response outside bound")
        return raw,response.headers.get("Content-Type","")
def norm(s):
    return " ".join(re.sub(r"[^a-z0-9]+"," ",s.lower()).split())
def title_key(s):
    s=norm(s)
    s=re.sub(r"^(?:(?:ep|episode) )?[0-9]+ ","",s)
    return re.sub(r"^military meditation coach ","",s)
def feed_url(data):
    rows=[r for r in data["results"] if r.get("collectionId")==1630223112 and norm(r.get("collectionName",""))=="military meditation coach" and norm(r.get("artistName",""))=="defense health agency"]
    require(len(rows)==1,"Official directory identity not confirmed")
    url=rows[0].get("feedUrl","")
    u=urllib.parse.urlsplit(url)
    require(trusted(url) and u.hostname in {"www.dvidshub.net","dvidshub.net"} and u.path.rstrip("/") == "/rss/podcast/530" and not u.query and not u.fragment,"Unexpected official feed URL")
    return url
def choose(feed,row):
    require(b"<!DOCTYPE" not in feed.upper() and b"<!ENTITY" not in feed.upper(),"Unsafe XML declaration")
    channel=ET.fromstring(feed).find("channel")
    require(channel is not None and norm(channel.findtext("title",""))=="military meditation coach","Official feed title mismatch")
    link=channel.findtext("link","")
    u=urllib.parse.urlsplit(link)
    require(trusted(link) and u.hostname in ("www.dvidshub.net","dvidshub.net") and u.path.rstrip("/")=="/podcast/530/military-meditation-coach","Official series link mismatch")
    matches=[i for i in channel.findall("item") if title_key(i.findtext("title",""))==title_key(row["title"])]
    # Some catalogue titles repeat. The exact individual publisher link disambiguates only when present.
    if len(matches)>1:
        matches=[i for i in matches if i.findtext("link","").rstrip("/")==row["source"]]
    require(len(matches)==1,"Exact episode missing or ambiguous")
    item=matches[0]
    item_link=item.findtext("link","")
    if item_link:
        require(item_link.rstrip("/")==row["source"],"Episode source link mismatch")
    enc=item.findall("enclosure")
    require(len(enc)==1,"Missing or ambiguous enclosure")
    url=enc[0].get("url","")
    require(trusted(url) and urllib.parse.urlsplit(url).hostname!="itunes.apple.com" and enc[0].get("type")=="audio/mpeg","Unsupported enclosure")
    filename=pathlib.PurePosixPath(urllib.parse.urlsplit(url).path).name
    if row["filename"]: require(filename==row["filename"],"Published filename mismatch")
    return url
def acquire(row,feed,root):
    require(row["approved"] is False and row["commercialRightsVerified"] is False and re.fullmatch(r"[a-z0-9-]+",row["candidate"]),"Unexpected candidate state")
    page,_=fetch(row["source"],4*1024*1024)
    words=" ".join(BeautifulSoup(page,"html.parser").stripped_strings)
    require("public domain" in words.lower() and "defense health agency" in words.lower() and norm(row["title"]) in norm(words),"Individual publisher declaration unavailable")
    url=choose(feed,row)
    raw,ctype=fetch(url,LIMIT)
    require(ctype.startswith("audio/") or ctype.startswith("application/octet-stream"),"Not audio")
    path=root/(row["candidate"]+".mp3")
    path.write_bytes(raw)
    info=json.loads(qa.run(["ffprobe","-v","error","-show_entries","format=duration:stream=codec_name,codec_type","-of","json",str(path)]).stdout)
    d=float(info["format"]["duration"]); streams=info["streams"]
    require(len(streams)==1 and streams[0]["codec_type"]=="audio" and streams[0]["codec_name"]=="mp3" and math.isfinite(d) and 120<=d<=3600,"Unsupported media")
    require(abs(d-row["expectedDuration"])<=3,"Published duration mismatch")
    qa.run(["ffmpeg","-v","error","-xerror","-i",str(path),"-f","null","-"])
    stats=qa.run(["ffmpeg","-hide_banner","-nostats","-i",str(path),"-af","silencedetect=n=-50dB:d=3,volumedetect","-f","null","-"]).stderr
    return {"candidate":row["candidate"],"sourceSha256":hashlib.sha256(raw).hexdigest(),"sourceBytes":len(raw),"duration":d,"fullDecodeVerified":True,"silenceEvents":stats.count("silence_start:"),"volumeMetrics":[x.strip() for x in stats.splitlines() if "mean_volume:" in x or "max_volume:" in x],"individualPublicDomainDeclarationVerified":True,"publisherFilenameMatched":bool(row["filename"]),"exactDvidsMasterMatchVerified":False,"commercialRightsVerified":False,"approved":False,"deploymentVerified":False}
def main(root):
    root.mkdir(exist_ok=False)
    reg=json.loads((ROOT/"official-dvids-candidates.json").read_text())
    require(reg["collectionId"]==1630223112 and reg["series"]==SERIES and len(reg["recordings"])==7,"Unexpected register")
    series,_=fetch(SERIES,4*1024*1024)
    words=" ".join(BeautifulSoup(series,"html.parser").stripped_strings)
    require("Military Meditation Coach" in words and "Defense Health Agency" in words,"Official series unavailable")
    # Directory confirms a separate DVIDS edition; the documented RSS path remains a candidate.
    raw,_=fetch(LOOKUP,2*1024*1024)
    url=feed_url(json.loads(raw))
    feed,_=fetch(url,4*1024*1024)
    report=[]
    for row in reg["recordings"]:
        try: report.append(acquire(row,feed,root))
        except ValueError as exc: report.append({"candidate":row["candidate"],"blockedReason":str(exc)[:160],"approved":False,"deploymentVerified":False})
        except Exception as exc: report.append({"candidate":row["candidate"],"errorType":type(exc).__name__,"approved":False,"deploymentVerified":False})
    n=sum(r.get("fullDecodeVerified") is True for r in report)
    print(json.dumps({"recordings":report,"successfulDownloads":n,"approved":False},indent=2))
    if not n: raise SystemExit("No successful official acquisitions")
if __name__=="__main__": main(pathlib.Path(sys.argv[1]))
