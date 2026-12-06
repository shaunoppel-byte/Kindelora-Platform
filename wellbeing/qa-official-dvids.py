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
# The exact CloudFront host identifies itself as DVIDS Public Media Distribution:
# https://d34w7g4gy10iej.cloudfront.net/ . Never allow arbitrary CDN hosts.
MEDIA_HOSTS={"www.dvidshub.net","dvidshub.net","media.dvidshub.net","media-cdn.dvidshub.net","d34w7g4gy10iej.cloudfront.net"}
def trusted_media(url,filename):
    u=urllib.parse.urlsplit(url)
    return bool(re.fullmatch(r"DOD_[0-9]+\.mp3",filename or "")) and u.scheme=="https" and u.hostname in MEDIA_HOSTS and not u.username and not u.password and u.port in (None,443) and pathlib.PurePosixPath(u.path).name==filename and not u.fragment
class Redirect(urllib.request.HTTPRedirectHandler):
    def __init__(self,filename=None):
        self.filename=filename
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        if self.filename is not None:
            u=urllib.parse.urlsplit(newurl)
            print(json.dumps({"mediaRedirectHost":u.hostname,"expectedFilenameMatched":pathlib.PurePosixPath(u.path).name==self.filename,"https":u.scheme=="https"}),flush=True)
            require(trusted_media(newurl,self.filename),"Untrusted or mismatched media redirect")
        else:
            require(trusted(newurl),"Untrusted publisher redirect")
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def fetch(url,limit,exact_final=False,media_filename=None):
    valid=(lambda u:trusted_media(u,media_filename)) if media_filename is not None else trusted
    require(valid(url),"Untrusted publisher URL")
    request=urllib.request.Request(url,headers={"User-Agent":"KINDELORA-Wellbeing-QA/1.0"})
    with urllib.request.build_opener(Redirect(media_filename)).open(request,timeout=40) as response:
        require(valid(response.geturl()),"Untrusted final URL")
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
def publisher_filename(words,row):
    # Independent filename evidence comes from the actual individual episode
    # page, never from the enclosure being evaluated.
    names=set(re.findall(r"(?<![A-Za-z0-9_])DOD_[0-9]+\.mp3(?![A-Za-z0-9_])",words,re.I))
    pinned=row.get("filename")
    if pinned:
        require(pinned in names,"Pinned filename not present on individual publisher page")
        return pinned
    require(len(names)==1,"Individual publisher filename missing or ambiguous")
    return next(iter(names))
def metadata_link_ok(url):
    if not url: return True
    u=urllib.parse.urlsplit(url)
    return u.scheme in ("http","https") and u.hostname in ("www.dvidshub.net","dvidshub.net") and not u.username and not u.password and u.port in (None,80,443)
def choose(feed,row,*,verified_feed_url=FEED,verified_filename=None):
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
    exact=[i for i in matches if episode_identity(i.findtext("link",""))==expected]
    if exact:
        require(len(exact)==1,"Ambiguous exact episode identity")
        item=exact[0]
    else:
        # Official feeds may omit individual episode IDs. Use a unique exact
        # title and independently verified source filename, never a conflicting
        # numeric ID or a link outside the publisher.
        require(verified_filename is not None and re.fullmatch(r"DOD_[0-9]+\.mp3",verified_filename,re.I),"Independent filename evidence required")
        require(len(matches)==1,"Exact title missing or ambiguous")
        item=matches[0]
        link=item.findtext("link","")
        require(metadata_link_ok(link) and episode_identity(link) is None,"Conflicting episode identity or untrusted link")
        # A malformed individual audio link is not evidence of an omitted ID.
        require(not urllib.parse.urlsplit(link).path.startswith("/audio/"),"Unrecognized individual audio link")
    print(json.dumps({"candidate":row["candidate"],"episodeIdentityMethod":"numeric-id" if exact else "unique-title-and-publisher-filename"}),flush=True)
    enc=item.findall("enclosure")
    require(len(enc)==1,"Missing or ambiguous enclosure")
    url=enc[0].get("url","")
    require(trusted(url) and urllib.parse.urlsplit(url).hostname!="itunes.apple.com" and enc[0].get("type")=="audio/mpeg","Unsupported enclosure")
    filename=pathlib.PurePosixPath(urllib.parse.urlsplit(url).path).name
    expected_filename=verified_filename or row.get("filename")
    if expected_filename: require(filename==expected_filename,"Published filename mismatch")
    return url
def acquire(row,feed,root,verified_feed_url):
    require(row["approved"] is False and row["commercialRightsVerified"] is False and re.fullmatch(r"[a-z0-9-]+",row["candidate"]),"Unexpected candidate state")
    page,_=fetch(row["source"],4*1024*1024)
    words=" ".join(BeautifulSoup(page,"html.parser").stripped_strings)
    require("public domain" in words.lower() and "defense health agency" in words.lower() and norm(row["title"]) in norm(words),"Individual publisher declaration unavailable")
    # Verify a filename on the individual page if its text exposes one. A
    # missing filename does not relax the numeric-ID path.
    independent_filename=None
    try: independent_filename=publisher_filename(words,row)
    except ValueError as exc:
        print(json.dumps({"candidate":row["candidate"],"filenameEvidence":str(exc)}),flush=True)
    url=choose(feed,row,verified_feed_url=verified_feed_url,verified_filename=independent_filename)
    media_filename=independent_filename or row.get("filename")
    require(media_filename is not None,"Independent or pinned filename needed for media delivery")
    raw,ctype=fetch(url,LIMIT,media_filename=media_filename)
    require(ctype.startswith("audio/") or ctype.startswith("application/octet-stream"),"Not audio")
    path=root/(row["candidate"]+".mp3")
    path.write_bytes(raw)
    info=json.loads(qa.run(["ffprobe","-v","error","-show_entries","format=duration:stream=codec_name,codec_type","-of","json",str(path)]).stdout)
    d=float(info["format"]["duration"]); streams=info["streams"]
    require(len(streams)==1 and streams[0]["codec_type"]=="audio" and streams[0]["codec_name"]=="mp3" and math.isfinite(d) and 120<=d<=3600,"Unsupported media")
    require(abs(d-row["expectedDuration"])<=3,"Published duration mismatch")
    qa.run(["ffmpeg","-v","error","-xerror","-i",str(path),"-f","null","-"])
    stats=qa.run(["ffmpeg","-hide_banner","-nostats","-i",str(path),"-af","silencedetect=n=-50dB:d=3,volumedetect","-f","null","-"]).stderr
    return {"candidate":row["candidate"],"sourceSha256":hashlib.sha256(raw).hexdigest(),"sourceBytes":len(raw),"duration":d,"fullDecodeVerified":True,"silenceEvents":stats.count("silence_start:"),"volumeMetrics":[x.strip() for x in stats.splitlines() if "mean_volume:" in x or "max_volume:" in x],"individualPublicDomainDeclarationVerified":True,"publisherFilenameMatched":bool(independent_filename or row["filename"]),"independentPublisherFilenameVerified":bool(independent_filename),"exactDvidsMasterMatchVerified":False,"commercialRightsVerified":False,"approved":False,"deploymentVerified":False}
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
