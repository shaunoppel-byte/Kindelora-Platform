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
def fetch(url,limit,exact_final=False):
    require(trusted(url),"Untrusted publisher URL")
    request=urllib.request.Request(url,headers={"User-Agent":"KINDELORA-Wellbeing-QA/1.0"})
    with urllib.request.build_opener(Redirect()).open(request,timeout=40) as response:
        require(trusted(response.geturl()),"Untrusted final URL")
        if exact_final:
            require(feed_identity(response.geturl()),"Official feed redirect changed identity")
        raw=response.read(limit+1)
        require(0<len(raw)<=limit,"Response outside bound")
        return raw,response.headers.get("Content-Type","")
def norm(s):
    return " ".join(re.sub(r"[^a-z0-9]+"," ",s.lower()).split())
def title_key(s):
    s=norm(s)
    s=re.sub(r"^(?:(?:ep|episode) )?[0-9]+ ","",s)
    return re.sub(r"^military meditation coach ","",s)
def feed_identity(url):
    u=urllib.parse.urlsplit(url)
    return trusted(url) and u.hostname in {"www.dvidshub.net","dvidshub.net"} and u.path.rstrip("/") == "/rss/podcast/530" and not u.query and not u.fragment
def episode_identity(url):
    # Feed hyperlinks can use HTTP, alternate host aliases, or short paths.
    # This is identity comparison only; every actual download remains HTTPS.
    u=urllib.parse.urlsplit(url)
    if u.scheme not in ("http","https") or u.hostname not in ("www.dvidshub.net","dvidshub.net") or u.username or u.password or u.port not in (None,80,443): return None
    match=re.fullmatch(r"/audio/([0-9]+)(?:/[a-zA-Z0-9-]+)?/?",u.path)
    return match.group(1) if match else None
def feed_url(data):
    rows=[r for r in data["results"] if r.get("collectionId")==1630223112 and norm(r.get("collectionName",""))=="military meditation coach" and norm(r.get("artistName",""))=="defense health agency"]
    require(len(rows)==1,"Official directory identity not confirmed")
    url=rows[0].get("feedUrl","")
    require(feed_identity(url),"Unexpected official feed URL")
    return url
def choose(feed,row,*,verified_feed_url=FEED):
    require(feed_identity(verified_feed_url),"Official feed identity mismatch")
    require(b"<!DOCTYPE" not in feed.upper() and b"<!ENTITY" not in feed.upper(),"Unsafe XML declaration")
    channel=ET.fromstring(feed).find("channel")
    require(channel is not None and norm(channel.findtext("title",""))=="military meditation coach","Official feed title mismatch")
    # Feed is tied to the exact official RSS path returned by the independent
    # publisher directory, and final redirect is checked. Channel marketing
    # links may point elsewhere on the site; they do not prove episode identity.
    link=channel.findtext("link","")
    u=urllib.parse.urlsplit(link)
    print(json.dumps({"candidate":row["candidate"],"channelLinkHost":u.hostname,"channelLinkPath":u.path[:180]}),flush=True)
    expected=episode_identity(row["source"])
    require(expected is not None,"Invalid pinned episode identity")
    items=channel.findall("item")
    matches=[i for i in items if title_key(i.findtext("title",""))==title_key(row["title"])]
    # Require the exact numeric DVIDS episode ID even when the title is unique.
    matches=[i for i in matches if episode_identity(i.findtext("link",""))==expected]
    if len(matches)!=1:
        # Diagnostic titles are public catalogue metadata, not media URLs.
        nearby=[{"title":i.findtext("title","")[:160],"episodeId":episode_identity(i.findtext("link",""))} for i in items if episode_identity(i.findtext("link",""))==expected or title_key(i.findtext("title",""))==title_key(row["title"])]
        print(json.dumps({"candidate":row["candidate"],"matchingMetadata":nearby[:8]}),flush=True)
    require(len(matches)==1,"Exact episode identity/title missing or ambiguous")
    item=matches[0]
    enc=item.findall("enclosure")
    require(len(enc)==1,"Missing or ambiguous enclosure")
    url=enc[0].get("url","")
    require(trusted(url) and urllib.parse.urlsplit(url).hostname!="itunes.apple.com" and enc[0].get("type")=="audio/mpeg","Unsupported enclosure")
    filename=pathlib.PurePosixPath(urllib.parse.urlsplit(url).path).name
    if row["filename"]: require(filename==row["filename"],"Published filename mismatch")
    return url
def acquire(row,feed,root,verified_feed_url):
    require(row["approved"] is False and row["commercialRightsVerified"] is False and re.fullmatch(r"[a-z0-9-]+",row["candidate"]),"Unexpected candidate state")
    page,_=fetch(row["source"],4*1024*1024)
    words=" ".join(BeautifulSoup(page,"html.parser").stripped_strings)
    require("public domain" in words.lower() and "defense health agency" in words.lower() and norm(row["title"]) in norm(words),"Individual publisher declaration unavailable")
    url=choose(feed,row,verified_feed_url=verified_feed_url)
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
    feed,_=fetch(url,4*1024*1024,exact_final=True)
    report=[]
    for row in reg["recordings"]:
        try: report.append(acquire(row,feed,root,url))
        except ValueError as exc: report.append({"candidate":row["candidate"],"blockedReason":str(exc)[:160],"approved":False,"deploymentVerified":False})
        except Exception as exc: report.append({"candidate":row["candidate"],"errorType":type(exc).__name__,"approved":False,"deploymentVerified":False})
    n=sum(r.get("fullDecodeVerified") is True for r in report)
    print(json.dumps({"recordings":report,"successfulDownloads":n,"approved":False},indent=2))
    if not n: raise SystemExit("No successful official acquisitions")
if __name__=="__main__": main(pathlib.Path(sys.argv[1]))
