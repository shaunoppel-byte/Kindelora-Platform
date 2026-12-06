"""New Yellowstone source-first candidates. No approval or production changes."""
import importlib
import json
import pathlib
import tempfile
import urllib.parse
from bs4 import BeautifulSoup
qa=importlib.import_module("qa-nps-candidates")
def require(ok,msg):
    if not ok: raise ValueError(msg)
def select_exact(html,row,page):
    soup=BeautifulSoup(html,"html.parser")
    headings=[h for h in soup.find_all(["h2","h3","h4"]) if " ".join(h.stripped_strings)==row["title"]]
    matched=[]
    for h in headings:
        for parent in h.parents:
            if parent.name in ("body","html","main") or any(other is not h for other in parent.find_all(["h2","h3","h4"])): break
            if row["description"] not in " ".join(parent.stripped_strings): continue
            urls=set()
            for tag in parent.find_all(True):
                for attr,val in tag.attrs.items():
                    if not isinstance(val,str) or attr not in ("src","href","data-src","data-url","data-audio","data-audio-src","data-audio-url","data-file","data-mp3"): continue
                    u=urllib.parse.urljoin(page,val)
                    if qa.valid_url(u) and urllib.parse.urlsplit(u).path.lower().endswith((".mp3",".wav",".ogg",".m4a")): urls.add(u)
            if urls:
                require(len(urls)==1,"Ambiguous exact item audio")
                matched.append(next(iter(urls)));break
    require(len(matched)==1,"Exact title and description did not identify one recording")
    return matched[0]
def acquire(row,root):
    rights,_,_=qa.fetch(row["licenseEvidence"],4*1024*1024)
    words=" ".join(BeautifulSoup(rights,"html.parser").stripped_strings).lower()
    require("public domain" in words and "used without limitation" in words and "national park service" in words,"Explicit publisher reuse statement missing")
    page,url,_=qa.fetch(row["source"],4*1024*1024)
    selected=select_exact(page,row,url)
    # Reuse established integrity/decode checks with this independently selected URL.
    original=qa.select_audio
    try:
        qa.select_audio=lambda html,title,page: select_exact(html,row,page)
        result=qa.qa(row,root)
    finally:
        qa.select_audio=original
    require(result["download"]==selected,"Publisher download URL changed")
    path=root/(row["candidate"]+".source")
    stats=qa.run(["ffmpeg","-hide_banner","-nostats","-i",str(path),"-map","0:a:0","-af","ebur128=peak=true","-f","null","-"]).stderr
    summary=stats.rsplit("Summary:",1)[-1]
    require("Integrated loudness:" in summary and "True peak:" in summary,"Loudness evidence unavailable")
    return {**result,"explicitReuseStatementVerified":True,"loudnessSummary":summary.strip(),"commercialRightsVerified":False,"browserPlaybackVerified":False}
def main():
    reg=json.loads((qa.ROOT/"yellowstone-source-candidates.json").read_text())
    rows=reg["recordings"]
    require(reg["baseline"]["count"]==13 and len(rows)==5 and len({r["candidate"] for r in rows})==5,"Unexpected batch")
    report=[]
    with tempfile.TemporaryDirectory(prefix="wellbeing-yellowstone-") as directory:
        for row in rows:
            try: report.append(acquire(row,pathlib.Path(directory)))
            except ValueError as exc: report.append({"candidate":row["candidate"],"blockedReason":str(exc)[:180],"approved":False})
            except Exception as exc: report.append({"candidate":row["candidate"],"errorType":type(exc).__name__,"approved":False})
    n=sum(r.get("fullDecodeVerified") is True and r.get("durationEligible") is True and r.get("codec")=="mp3" for r in report)
    print(json.dumps({"recordings":report,"eligibleTechnicalCandidates":n,"approved":False},indent=2))
    if not n: raise SystemExit("No original eligible-duration MP3 candidates acquired")
if __name__=="__main__": main()
