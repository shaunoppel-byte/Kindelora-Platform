"""First-pass acquisition only: exact public publisher podcast enclosures, no login or approval."""
import hashlib
import importlib
import json
import math
import pathlib
import re
import tempfile
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
ROOT=pathlib.Path(__file__).resolve().parent
LIMIT=64*1024*1024
PUBLIC_FEED="https://feeds.soundcloud.com/users/soundcloud:users:340020548/sounds.rss"
PUBLISHER_PROFILE="https://soundcloud.com/militarymeditationcoach"
def valid_url(url):
    u=urllib.parse.urlsplit(url)
    h=u.hostname or ""
    return u.scheme=="https" and not u.username and not u.password and u.port in (None,443) and (h in {"itunes.apple.com","feeds.soundcloud.com","soundcloud.com","www.soundcloud.com","www.dvidshub.net","dvidshub.net","media.dvidshub.net"} or h.endswith(".sndcdn.com"))
class Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        if not valid_url(newurl): raise ValueError("Untrusted public media redirect")
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def fetch(url,limit):
    if not valid_url(url): raise ValueError("Untrusted publisher URL")
    request=urllib.request.Request(url,headers={"User-Agent":"KINDELORA-Wellbeing-QA/1.0"})
    with urllib.request.build_opener(Redirect()).open(request,timeout=30) as r:
        if not valid_url(r.geturl()): raise ValueError("Untrusted final URL")
        body=r.read(limit+1)
        if not 0<len(body)<=limit: raise ValueError("Response size outside bound")
        return body,r.headers.get("Content-Type","")
def normalize(title):
    return " ".join(re.sub(r"[^a-z0-9]+"," ",title.lower()).split())
def choose_enclosure(feed,title,verified_profile=False):
    if b"<!DOCTYPE" in feed.upper() or b"<!ENTITY" in feed.upper(): raise ValueError("XML declarations not allowed")
    channel=ET.fromstring(feed).find("channel")
    if channel is None or "military meditation coach" not in normalize(channel.findtext("title","")): raise ValueError("Publisher podcast identity mismatch")
    author=channel.findtext("{http://www.itunes.com/dtds/podcast-1.0.dtd}author","")
    if "defense health agency" not in normalize(author):
        link=channel.findtext("link","")
        if not (verified_profile and normalize(author)=="military meditation coach" and link.rstrip("/")==PUBLISHER_PROFILE): raise ValueError("Publisher author not confirmed")
    expected=normalize(title)
    def matches(value):
        value=normalize(value)
        # Publisher titles carry exact episode-number prefixes, e.g. Ep 57 A Quick Body Scan.
        value=re.sub(r"^(?:ep|episode) [0-9]+ ","",value)
        return value in {expected,"military meditation coach "+expected}
    items=[item for item in channel.findall("item") if matches(item.findtext("title",""))]
    if len(items)!=1: raise ValueError("Exact episode missing or ambiguous in public feed")
    enclosures=items[0].findall("enclosure")
    if len(enclosures)!=1: raise ValueError("Missing or ambiguous enclosure")
    url=enclosures[0].get("url","")
    if not valid_url(url) or enclosures[0].get("type")!="audio/mpeg": raise ValueError("Unsupported public audio enclosure")
    return url
def publisher_profile_verified():
    raw,_=fetch(PUBLISHER_PROFILE,4*1024*1024)
    words=" ".join(BeautifulSoup(raw,"html.parser").stripped_strings)
    if "military meditation coach" not in normalize(words) or "produced by the defense health agency" not in normalize(words): raise ValueError("Official podcast profile identity missing")
    return True
def publisher_feed():
    # The publisher's public syndicated feed is separately listed by the podcast directory.
    # No authentication, player extraction or protected download endpoint.
    try:
        feed,_=fetch(PUBLIC_FEED,4*1024*1024)
        return feed,publisher_profile_verified()
    except Exception as exc:
        print("Public feed unavailable:",type(exc).__name__)
    raw,_=fetch("https://itunes.apple.com/lookup?id=1313813296&entity=podcast&country=us",2*1024*1024)
    rows=[r for r in json.loads(raw)["results"] if r.get("collectionId")==1313813296 and "military meditation coach" in normalize(r.get("collectionName","")) and "defense health agency" in normalize(r.get("artistName",""))]
    if len(rows)!=1: raise ValueError("Exact podcast directory identity not confirmed")
    feed,_=fetch(rows[0]["feedUrl"],4*1024*1024)
    return feed,False
def guided_qa(row,feed,root,verified_profile=False):
    if row["approved"] is not False or not re.fullmatch(r"[a-z0-9-]+",row["candidate"]): raise ValueError("Unexpected identity or approval")
    page,_=fetch(row["source"],4*1024*1024)
    content=" ".join(BeautifulSoup(page,"html.parser").stripped_strings)
    # A series-level entry is only an acquisition lead, not individual rights evidence.
    series_only=row.get("seriesOnly") is True
    if series_only and row["source"]!="https://www.dvidshub.net/podcast/530/military-meditation-coach": raise ValueError("Untrusted series identity")
    if (not series_only and "public domain" not in content.lower()) or "defense health agency" not in content.lower() or normalize(row["title"]) not in normalize(content): raise ValueError("Publisher source declaration unavailable")
    url=choose_enclosure(feed,row["title"],verified_profile)
    raw,ctype=fetch(url,LIMIT)
    if not (ctype.startswith("audio/") or ctype.startswith("application/octet-stream")): raise ValueError("Not a public audio response")
    path=root/(row["candidate"]+".mp3")
    path.write_bytes(raw)
    qa=importlib.import_module("qa-nps-candidates")
    info=json.loads(qa.run(["ffprobe","-v","error","-show_entries","format=duration:stream=codec_name,codec_type","-of","json",str(path)]).stdout)
    streams=info["streams"];duration=float(info["format"]["duration"])
    if len(streams)!=1 or streams[0]["codec_type"]!="audio" or streams[0]["codec_name"]!="mp3" or not math.isfinite(duration) or not 120<=duration<=3600: raise ValueError("Unsupported original audio")
    if row["expectedDuration"] is not None and abs(duration-row["expectedDuration"])>3: raise ValueError("Published duration mismatch")
    qa.run(["ffmpeg","-v","error","-xerror","-i",str(path),"-f","null","-"])
    stats=qa.run(["ffmpeg","-hide_banner","-nostats","-i",str(path),"-af","silencedetect=n=-50dB:d=3,volumedetect","-f","null","-"]).stderr
    return {"candidate":row["candidate"],"sourceSha256":hashlib.sha256(raw).hexdigest(),"sourceBytes":len(raw),"duration":duration,"fullDecodeVerified":True,"silenceEvents":stats.count("silence_start:"),"volumeMetrics":[x.strip() for x in stats.splitlines() if "mean_volume:" in x or "max_volume:" in x],"individualPublicDomainDeclarationVerified":not series_only,"exactDvidsMasterMatchVerified":False,"commercialRightsVerified":False,"approved":False,"deploymentVerified":False}
def main():
    reg=json.loads((ROOT/"expansion-batch-03.json").read_text())
    qa=importlib.import_module("qa-nps-candidates")
    report=[]
    with tempfile.TemporaryDirectory(prefix="wellbeing-batch03-") as directory:
        root=pathlib.Path(directory)
        try: feed,verified_profile=publisher_feed()
        except Exception: feed=None
        for row in reg["newNps"]+reg["guided"]:
            try:
                if row in reg["guided"]:
                    if feed is None: raise ValueError("Official public podcast feed unavailable")
                    result=guided_qa(row,feed,root,verified_profile)
                else: result=qa.qa(row,root)
                report.append(result)
            except Exception as exc:
                # Do not log signed media URLs or response bodies.
                report.append({"candidate":row["candidate"],"errorType":type(exc).__name__,"approved":False,"deploymentVerified":False})
    print(json.dumps(report,indent=2))
    if not any(r.get("fullDecodeVerified") for r in report): raise SystemExit("No successful acquisitions")
if __name__=="__main__": main()
