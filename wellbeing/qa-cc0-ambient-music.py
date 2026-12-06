"""Publisher-exposed original public downloads only; never use streaming previews."""
import hashlib
import importlib
import json
import math
import pathlib
import re
import tempfile
import urllib.parse
import urllib.request
from bs4 import BeautifulSoup
qa=importlib.import_module("qa-nps-candidates")
ROOT=pathlib.Path(__file__).resolve().parent
HOSTS={"freemusicarchive.org","www.freemusicarchive.org","files.freemusicarchive.org"}
def require(ok,msg):
    if not ok: raise ValueError(msg)
def trusted(url):
    u=urllib.parse.urlsplit(url)
    return u.scheme=="https" and u.hostname in HOSTS and not u.username and not u.password and u.port in (None,443) and not u.fragment
class Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        require(trusted(newurl),"Untrusted archive redirect")
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def fetch(url,limit):
    require(trusted(url),"Untrusted publisher URL")
    request=urllib.request.Request(url,headers={"User-Agent":"KINDELORA-Wellbeing-QA/1.0"})
    with urllib.request.build_opener(Redirect()).open(request,timeout=40) as response:
        require(trusted(response.geturl()),"Untrusted final URL")
        raw=response.read(limit+1)
        require(0<len(raw)<=limit,"Response outside bound")
        return raw,response.geturl(),response.headers.get("Content-Type","")
def select_download(html,row,page):
    soup=BeautifulSoup(html,"html.parser")
    words=" ".join(soup.stripped_strings)
    require(row["title"]+" by "+row["creator"]+" is licensed under a CC0 1.0 Universal License" in words,"Exact track-specific CC0 declaration unavailable")
    headings=soup.select("h1,h2,h3,h4,h5,h6,[role=heading]")
    exact_headings={row["title"],row["title"]+" by "+row["creator"]}
    require(any(" ".join(h.stripped_strings) in exact_headings for h in headings),"Exact track heading unavailable")
    urls=set()
    for a in soup.find_all("a",href=True):
        label=" ".join([" ".join(a.stripped_strings),str(a.get("title","")),str(a.get("aria-label",""))]).lower()
        if "download" not in label and not a.has_attr("download"): continue
        url=urllib.parse.urljoin(page,a["href"])
        u=urllib.parse.urlsplit(url)
        if not trusted(url): continue
        if not (u.path.lower().endswith(".mp3") or re.fullmatch(r"/(?:index.php/)?(?:track/)?download(?:/[a-zA-Z0-9_-]+)+/?",u.path)): continue
        if "preview" in u.path.lower(): continue
        urls.add(url)
    require(len(urls)==1,"No unique publisher-exposed original download")
    return next(iter(urls))
def track_path(url):
    u=urllib.parse.urlsplit(url)
    require(trusted(url) and u.hostname in {"freemusicarchive.org","www.freemusicarchive.org"} and not u.query,"Unexpected track page URL")
    path=u.path.removeprefix("/index.php").rstrip("/")
    require(re.fullmatch(r"/music/[a-zA-Z0-9_-]+/[a-zA-Z0-9_-]+/[a-zA-Z0-9_-]+",path),"Unexpected track page path")
    return path
def discover_download(row):
    source=row["source"]
    path=track_path(source)
    alternate=urllib.parse.urlunsplit(("https",urllib.parse.urlsplit(source).netloc,"/index.php"+path+"/","",""))
    failures=[]
    for page_url in dict.fromkeys((source,alternate)):
        # Only retry a successful public HTML response with missing expected markup.
        # HTTP access errors, untrusted redirects and wrong track pages fail closed.
        html,final,ctype=fetch(page_url,4*1024*1024)
        require(track_path(final)==path,"Publisher redirected to a different track")
        require(ctype.lower().split(";",1)[0].strip() in {"text/html","application/xhtml+xml"},"Publisher response is not HTML")
        try:
            return select_download(html,row,final)
        except ValueError as exc:
            failures.append(str(exc))
            if str(exc) not in {"Exact track heading unavailable","Exact track-specific CC0 declaration unavailable","No unique publisher-exposed original download"}:
                raise
    raise ValueError("Both public track routes blocked: "+"; ".join(failures))
def acquire(row,root):
    require(row["approved"] is False and row["commercialRightsVerified"] is False and re.fullmatch(r"[a-z0-9-]+",row["candidate"]),"Unexpected candidate state")
    download=discover_download(row)
    raw,_,ctype=fetch(download,64*1024*1024)
    require(ctype.startswith("audio/") or ctype.startswith("application/octet-stream"),"Download is not public audio")
    path=root/(row["candidate"]+".mp3")
    path.write_bytes(raw)
    info=json.loads(qa.run(["ffprobe","-v","error","-show_entries","format=duration:stream=codec_name,codec_type","-of","json",str(path)]).stdout)
    d=float(info["format"]["duration"]); streams=info["streams"]
    require(len(streams)==1 and streams[0]["codec_type"]=="audio" and streams[0]["codec_name"]=="mp3" and math.isfinite(d) and 1100<=d<=1300,"Not an eligible full-length MP3")
    qa.run(["ffmpeg","-v","error","-xerror","-i",str(path),"-f","null","-"])
    stats=qa.run(["ffmpeg","-hide_banner","-nostats","-i",str(path),"-map","0:a:0","-af","ebur128=peak=true","-f","null","-"]).stderr
    summary=stats.rsplit("Summary:",1)[-1]
    require("Integrated loudness:" in summary and "True peak:" in summary,"Objective quality summary unavailable")
    return {"candidate":row["candidate"],"sourceSha256":hashlib.sha256(raw).hexdigest(),"sourceBytes":len(raw),"duration":d,"trackCC0DeclarationVerified":True,"fullDecodeVerified":True,"loudnessSummary":summary.strip(),"approved":False,"commercialRightsVerified":False,"browserPlaybackVerified":False}
def main():
    reg=json.loads((ROOT/"cc0-ambient-music-candidates.json").read_text())
    require(reg["baseline"]["count"]==13 and len(reg["recordings"])==5 and len({r["candidate"] for r in reg["recordings"]})==5,"Unexpected batch")
    report=[]
    with tempfile.TemporaryDirectory(prefix="wellbeing-cc0-music-") as directory:
        for row in reg["recordings"]:
            try: report.append(acquire(row,pathlib.Path(directory)))
            except ValueError as exc: report.append({"candidate":row["candidate"],"blockedReason":str(exc)[:160],"approved":False})
            except Exception as exc: report.append({"candidate":row["candidate"],"errorType":type(exc).__name__,"approved":False})
    n=sum(r.get("fullDecodeVerified") is True for r in report)
    print(json.dumps({"recordings":report,"successfulDownloads":n,"approved":False},indent=2))
    if not n: raise SystemExit("No full-length official audio acquired")
if __name__=="__main__": main()
